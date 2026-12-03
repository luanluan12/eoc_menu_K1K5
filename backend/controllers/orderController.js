const Order = require("../models/Order");
const Menu = require("../models/Menu");
const User = require("../models/User");
const QRCode = require("qrcode");
const moment = require("moment-timezone");
const XLSX = require("xlsx");
const fs = require("fs");
const sendMail = require("../utils/mail");
const orderSuccessTemplate = require("../utils/orderSuccessTemplate");
const { verifyOrderToken } = require("../utils/orderToken");
const { uploadReviewImage } = require("../services/r2Storage");
const normalizeMealStructure = require("../utils/normalizeMealStructure");
const {
  getMealPeriodAt,
  getMealsForPeriod,
  hasAnyReceivedPeriod,
  isPeriodReceived,
  markPeriodReceived,
} = require("../utils/mealCheckin");

// ===========================================
// Có được phép đặt món?
// ===========================================

const canOrder = (menu) => {
  const now = moment().tz("Asia/Ho_Chi_Minh");
  // `published` là dấu hiệu menu đã được admin gửi. Không dùng openTime để
  // chặn vì các menu đã publish trước khi áp dụng logic mới vẫn giữ openTime cũ.
  return menu?.status === "published"
    && now.isSameOrBefore(moment(menu.deadline));
};

const hasSelectedMeal = (days = []) =>
  days.some(
    (day) =>
      (Array.isArray(day.mains) && day.mains.length > 0) ||
      Boolean(day.drink) ||
      Boolean(day.soup),
  );

const getDefaultMealStructure = (guestType) => guestType === "expert"
  ? [
      { id: "breakfast", label: "Buổi sáng", required: false, autoSelect: true, options: [{ id: "breakfast", label: "Thực đơn sáng" }] },
      { id: "lunch", label: "Buổi trưa", required: true, options: ["rice", "vegetarian", "noodles", "soup"].map((id) => ({ id, label: id })) },
    ]
  : [
      { id: "lunch", label: "Buổi trưa", required: true, options: ["rice", "vegetarian", "noodles", "soup"].map((id) => ({ id, label: id })) },
      { id: "dinner", label: "Buổi chiều", required: false, options: ["rice", "vegetarian", "noodles", "soup"].map((id) => ({ id, label: id })) },
    ];

const saveNewOrCancelledOrder = async ({ existingOrder, userId, menu, days }) => {
  if (
    existingOrder &&
    existingOrder.status === "ordered" &&
    hasSelectedMeal(existingOrder.days)
  ) {
    return null;
  }

  const order = existingOrder || new Order({ user: userId });
  order.menu = menu._id;
  order.week = menu.week;
  order.days = days;
  order.status = "ordered";
  order.qrToken = "";
  await order.save();

  return order;
};

const sendOrderConfirmation = async ({ user, menu, order }) => {
  try {
    const language = (user.language || "vi").toLowerCase();
    await sendMail({
      to: user.email,
      subject: language === "en"
        ? `Meal order confirmed for ${menu.week}`
        : `Xác nhận đặt món ${menu.week}`,
      html: orderSuccessTemplate(user, order, language),
    });
  } catch (error) {
    // The order is already committed; email provider failure must not report the order as failed.
    console.error("Order saved, but confirmation email failed:", error.message);
  }
};

const sendOrderConfirmationInBackground = ({ user, userId, menu, order }) => {
  setImmediate(async () => {
    try {
      const recipient = user || await User.findById(userId);
      if (!recipient) throw new Error("Không tìm thấy user để gửi email xác nhận.");
      await sendOrderConfirmation({ user: recipient, menu, order });
    } catch (error) {
      console.error("Order saved, but confirmation email could not be started:", error.message);
    }
  });
};

// ===========================================
// Build Order Days
// Dùng chung cho Create / Update / Invite
// ===========================================

const buildOrderDays = (menu, days) => {
  if (!Array.isArray(days) || days.length !== menu.days.length) {
    throw new Error("Số ngày đặt món phải khớp với menu.");
  }

  const mealStructure = normalizeMealStructure(menu, getDefaultMealStructure(menu.guestType));
  return menu.days.map((menuDay, dayIndex) => {
    if (menuDay.orderingClosed) {
      return { date: menuDay.date, mains: [], selections: {}, drink: null, soup: null };
    }

    const legacyMeals = {
      lunch: {
        rice: (menuDay.mains || []).filter((dish) => !dish.vegetarian),
        vegetarian: (menuDay.mains || []).filter((dish) => dish.vegetarian),
        noodles: menuDay.drinks || [],
        soup: menuDay.soups || [],
      },
      dinner: {},
    };
    // Some older or partially migrated menus contain both `meals` and legacy
    // fields. Resolve each category independently so one populated flexible
    // category does not hide legacy rice (or other categories) on the same day.
    const menuOptions = mealStructure.flatMap(({ id: mealPeriod, options }) =>
      options.flatMap(({ id: category, label: categoryLabel }) => {
        const flexibleDishes = (menuDay.meals?.[mealPeriod]?.[category] || [])
          .filter((dish) => dish?.name?.trim());
        const dishes = flexibleDishes.length
          ? flexibleDishes
          : legacyMeals[mealPeriod]?.[category] || [];
        return dishes
          .filter((dish) => dish?.name?.trim())
          .map((dish) => ({ dish, mealPeriod, category, categoryLabel }));
      }),
    );
    const requestedMains = (days[dayIndex]?.mains || []).filter((item) => Number(item.quantity || 1) > 0);
    const requestedSelections = days[dayIndex]?.selections || {};
    const hasAnySelection = mealStructure.some((periodConfig) => {
      const { id: period, options = [], choiceGroups = [] } = periodConfig;
      const selection = requestedSelections[period];
      if (choiceGroups.length) {
        const hasGroupSelection = choiceGroups.some((group) => Boolean(selection?.[group.id]));
        const manualOptions = options.filter((option) => !option.choiceGroup && !option.autoSelect);
        const hasAlternative = typeof selection === "string" && manualOptions.some((option) => option.id === selection);
        const hasManualDish = requestedMains.some((item) => (item.mealPeriod || "lunch") === period
          && manualOptions.some((option) => option.id === item.category));
        return hasGroupSelection || hasAlternative || hasManualDish;
      }
      const manualOptions = periodConfig.autoSelect ? [] : options.filter((option) => !option.autoSelect);
      const hasManualSelection = manualOptions.some((option) => option.id === selection)
        || requestedMains.some((item) => (item.mealPeriod || "lunch") === period
          && manualOptions.some((option) => option.id === item.category));
      return hasManualSelection;
    });
    if (!hasAnySelection) {
      return { date: menuDay.date, mains: [], selections: {}, drink: null, soup: null };
    }
    const selectedCategories = {};
    for (const periodConfig of mealStructure) {
      const period = periodConfig.id;
      const categories = periodConfig.options.map((option) => option.id);
      if (periodConfig.choiceGroups?.length) {
        const savedPeriodSelection = requestedSelections[period];
        const manualOptions = periodConfig.options.filter((option) => !option.choiceGroup && !option.autoSelect);
        const selectedAlternative = typeof savedPeriodSelection === "string"
          ? savedPeriodSelection
          : manualOptions.find((option) => requestedMains.some((item) => (item.mealPeriod || "lunch") === period && item.category === option.id))?.id;
        if (selectedAlternative) {
          if (!manualOptions.some((option) => option.id === selectedAlternative)) {
            throw new Error(`Ngày ${dayIndex + 1}: Nhóm món ${selectedAlternative} không hợp lệ.`);
          }
          if (!menuOptions.some((item) => item.mealPeriod === period && item.category === selectedAlternative)) {
            throw new Error(`Ngày ${dayIndex + 1}: Nhóm ${manualOptions.find((option) => option.id === selectedAlternative)?.label || selectedAlternative} chưa có món trong menu.`);
          }
          selectedCategories[period] = selectedAlternative;
          continue;
        }
        const requestedPeriod = savedPeriodSelection && typeof savedPeriodSelection === "object"
          ? savedPeriodSelection
          : {};
        const periodSelections = {};
        for (const group of periodConfig.choiceGroups) {
          const groupOptions = periodConfig.options.filter((option) => option.choiceGroup === group.id);
          const categoriesFromMains = [...new Set(requestedMains
            .filter((item) => (item.mealPeriod || "lunch") === period && groupOptions.some((option) => option.id === item.category))
            .map((item) => item.category))];
          const selected = requestedPeriod[group.id] || categoriesFromMains[0] || null;
          if (selected && !groupOptions.some((option) => option.id === selected)) {
            throw new Error(`Ngày ${dayIndex + 1}: Lựa chọn ${group.label} không hợp lệ.`);
          }
          if (categoriesFromMains.some((category) => category !== selected)) {
            throw new Error(`Ngày ${dayIndex + 1}: Chỉ được chọn một món trong nhóm ${group.label}.`);
          }
          if (selected) periodSelections[group.id] = selected;
        }
        const missingRequiredGroup = periodConfig.choiceGroups.some((group) => group.required && !periodSelections[group.id]);
        if (missingRequiredGroup) {
          selectedCategories[period] = {};
          continue;
        }
        selectedCategories[period] = periodSelections;
        continue;
      }
      const categoriesFromMains = [...new Set(requestedMains
        .filter((item) => (item.mealPeriod || "lunch") === period)
        .map((item) => categories.includes(item.category) ? item.category : ""))].filter(Boolean);
      const autoOption = periodConfig.autoSelect ? periodConfig.options.find(({ id }) =>
        (menuDay.meals?.[period]?.[id] || []).some((dish) => dish?.name?.trim()),
      )?.id : null;
      const skipAutomaticMeal = period === "breakfast" && requestedSelections[period] === "__skip__";
      const category = skipAutomaticMeal ? "__skip__" : autoOption || requestedSelections[period] || categoriesFromMains[0] || null;
      if (category && category !== "__skip__" && !categories.includes(category)) {
        throw new Error(`Ngày ${dayIndex + 1}: Nhóm món ${periodConfig.label} không hợp lệ.`);
      }
      if (categoriesFromMains.some((value) => value !== category)) {
        throw new Error(`Ngày ${dayIndex + 1}: Chỉ được chọn một option cho mỗi buổi.`);
      }
      selectedCategories[period] = category;
    }

    const selectedOptions = mealStructure.flatMap(({ id: period, options, choiceGroups }) => {
      const periodSelection = selectedCategories[period];
      if (period === "breakfast" && periodSelection === "__skip__") return [];
      const periodActive = choiceGroups?.length && (typeof periodSelection === "string"
        ? Boolean(periodSelection)
        : Object.values(periodSelection || {}).some(Boolean));
      const selected = choiceGroups?.length
        ? typeof periodSelection === "string"
          ? [periodSelection]
          : periodActive ? [...Object.values(periodSelection || {}), ...options.filter((option) => option.autoSelect).map(({ id }) => id)] : []
        : [selectedCategories[period]].filter(Boolean);
      return selected.flatMap((category) => {
        const matches = menuOptions.filter((item) => item.mealPeriod === period && item.category === category);
        if (matches.length === 0) {
          const option = options.find((item) => item.id === category);
          const requiredGroup = choiceGroups?.find((group) => group.id === option?.choiceGroup && group.required);
          if (!option?.autoSelect && (requiredGroup || (!choiceGroups?.length && mealStructure.find((item) => item.id === period)?.required))) {
            throw new Error(`Ngày ${dayIndex + 1}: Nhóm ${option?.label || category} chưa có món trong menu.`);
          }
        }
        return matches;
      });
    });

    return {
      date: menuDay.date,
      selections: selectedCategories,
      mains: selectedOptions.map(({ dish, mealPeriod, category, categoryLabel }) => ({
        dishId: dish._id,
        name: dish.name,
        nameEn: dish.nameEn || "",
        image: dish.image || "",
        quantity: 1,
        mealPeriod,
        category,
        categoryLabel,
      })),
      drink: null,
      soup: null,
    };
  });
};

// ===========================================
// Verify Invite
// ===========================================

exports.verifyInvite = async (
  req,

  res,
) => {
  try {
    const { token } = req.body;

    const payload = verifyOrderToken(token);

    const user = await User.findById(payload.userId).select(
      "name email employeeId guestType",
    );

    if (!user) {
      return res.status(404).json({
        success: false,

        message: "User not found.",
      });
    }

    const menu = await Menu.findById(payload.menuId);

    if (!menu) {
      return res.status(404).json({
        success: false,

        message: "Menu not found.",
      });
    }

    if (menu.guestType !== (user.guestType === "expert" ? "expert" : "employee")) {
      return res.status(403).json({ success: false, message: "Menu không dành cho nhóm user này." });
    }

    if (menu.status !== "published") {
      return res.status(400).json({
        success: false,

        message: "Menu chưa Publish.",
      });
    }

    return res.json({
      success: true,

      data: {
        user,

        menu,
      },
    });
  } catch (err) {
    console.error(err);

    return res.status(401).json({
      success: false,

      message: "Link không hợp lệ hoặc đã hết hạn.",
    });
  }
};

// ===========================================
// Create Order (Đăng nhập)
// ===========================================

exports.createOrder = async (req, res) => {
  try {
    const {
      menuId,

      days,
    } = req.body;

    const userId = req.user.id;

    const menu = await Menu.findById(menuId);

    if (!menu) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy Menu.",
      });
    }

    const orderingUser = await User.findById(userId).select("guestType");
    const guestType = orderingUser?.guestType === "expert" ? "expert" : "employee";
    if (menu.guestType !== guestType) {
      return res.status(403).json({ success: false, message: "Menu không dành cho nhóm user của bạn." });
    }

    if (!canOrder(menu)) {
      return res.status(400).json({
        success: false,

        message: "Hiện không nằm trong thời gian đặt món.",
      });
    }

    if (menu.status !== "published") {
      return res.status(400).json({
        success: false,

        message: "Menu chưa được Publish.",
      });
    }

    const existed = await Order.findOne({
      user: userId,

      week: menu.week,
    });

    const orderDays = buildOrderDays(
      menu,

      days,
    );

    const order = await saveNewOrCancelledOrder({
      existingOrder: existed,
      userId,
      menu,
      days: orderDays,
    });

    if (!order) {
      return res.status(400).json({
        success: false,

        message: "Bạn đã đặt món tuần này.",
      });
    }
    // Respond after persistence; an unresponsive email provider must not keep
    // the user-facing order request open.
    sendOrderConfirmationInBackground({ userId, menu, order });

    return res.status(201).json({
      success: true,

      message: "Đặt món thành công.",

      data: order,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Create Order From Invite
// ===========================================

exports.createOrderFromInvite = async (
  req,

  res,
) => {
  try {
    const {
      token,

      days,
    } = req.body;

    const payload = verifyOrderToken(token);

    const user = await User.findById(payload.userId);

    if (!user) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy User.",
      });
    }

    const menu = await Menu.findById(payload.menuId);

    if (!menu) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy Menu.",
      });
    }

    if (menu.guestType !== (user.guestType === "expert" ? "expert" : "employee")) {
      return res.status(403).json({ success: false, message: "Menu không dành cho nhóm user này." });
    }

    if (menu.status !== "published") {
      return res.status(400).json({
        success: false,

        message: "Menu chưa Publish.",
      });
    }

    if (!canOrder(menu)) {
      return res.status(400).json({
        success: false,
        message: "Hiện không nằm trong thời gian đặt món.",
      });
    }

    const existed = await Order.findOne({
      user: user._id,

      week: menu.week,
    });

    const orderDays = buildOrderDays(
      menu,

      days,
    );

    const order = await saveNewOrCancelledOrder({
      existingOrder: existed,
      userId: user._id,
      menu,
      days: orderDays,
    });

    if (!order) {
      return res.status(400).json({
        success: false,

        message: "Bạn đã đặt món tuần này.",
      });
    }

    sendOrderConfirmationInBackground({ user, menu, order });

    return res.status(201).json({
      success: true,

      message: "Đặt món thành công.",

      data: order,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Update Order
// ===========================================

exports.updateOrder = async (req, res) => {
  try {
    // if (!canOrder()) {

    //     return res.status(400).json({

    //         success: false,

    //         message: "Hiện không nằm trong thời gian chỉnh sửa."

    //     });

    // }

    const { id } = req.params;

    const { days } = req.body;

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy đơn đặt món.",
      });
    }

    if (String(order.user) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,

        message: "Không có quyền.",
      });
    }

    const menu = await Menu.findById(order.menu);

    if (!menu) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy Menu.",
      });
    }

    if (new Date() > new Date(menu.deadline)) {
      return res.status(400).json({
        success: false,

        message: "Đã hết thời gian chỉnh sửa.",
      });
    }

    const orderDays = buildOrderDays(
      menu,

      days,
    );

    order.days = orderDays;

    await order.save();

    return res.json({
      success: true,

      message: "Cập nhật thành công.",

      data: order,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Admin EOC Update Order
// ===========================================

exports.adminUpdateOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { days } = req.body;

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy đơn đặt món.",
      });
    }

    const menu = await Menu.findById(order.menu);

    if (!menu) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy Menu.",
      });
    }

    const updatedDays = buildOrderDays(menu, days);

    // Việc sửa món không được làm mất trạng thái nhận món hoặc đánh giá đã có.
    order.days = updatedDays.map((updatedDay) => {
      const existingDay = order.days.find(
        (day) =>
          moment(day.date).tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD") ===
          moment(updatedDay.date)
            .tz("Asia/Ho_Chi_Minh")
            .format("YYYY-MM-DD"),
      );

      return {
        ...updatedDay,
        received: existingDay?.received || false,
        receivedAt: existingDay?.receivedAt || null,
        receivedLunch: existingDay?.receivedLunch || false,
        receivedLunchAt: existingDay?.receivedLunchAt || null,
        receivedBreakfast: existingDay?.receivedBreakfast || false,
        receivedBreakfastAt: existingDay?.receivedBreakfastAt || null,
        receivedDinner: existingDay?.receivedDinner || false,
        receivedDinnerAt: existingDay?.receivedDinnerAt || null,
        review: existingDay?.review || null,
      };
    });

    await order.save();

    const result = await Order.findById(order._id)
      .populate("user", "employeeId name email kitchen")
      .populate("menu", "week year status days deadline openTime");

    return res.json({
      success: true,
      message: "Cập nhật đơn đặt món thành công.",
      data: result,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// ===========================================
// Cancel Order
// ===========================================

exports.cancelOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy đơn.",
      });
    }

    // Chỉ chủ đơn được hủy

    if (String(order.user) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,

        message: "Không có quyền.",
      });
    }

    const menu = await Menu.findById(order.menu);

    if (!canOrder(menu)) {
      return res.status(400).json({
        success: false,
        message: "Hiện không nằm trong thời gian hủy.",
      });
    }

    order.status = "cancelled";

    await order.save();

    return res.json({
      success: true,

      message: "Đã hủy đơn.",
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Lịch sử đặt món của User
// ===========================================

exports.getHistory = async (req, res) => {
  try {
    const orders = await Order.find({
      user: req.user.id,
    })

      .populate(
        "menu",

        "week year status",
      )

      .sort({
        createdAt: -1,
      });

    return res.json({
      success: true,

      data: orders,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Đánh giá bữa ăn
// ===========================================

exports.submitReview = async (req, res) => {
  try {
    const { orderId, date, rating, comment } = req.body;

    if (rating < 1 || rating > 10) {
      return res.status(400).json({
        success: false,

        message: "Điểm phải từ 1 đến 10.",
      });
    }

    const order = await Order.findById(orderId);

    if (!order) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy đơn.",
      });
    }

    if (String(order.user) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,

        message: "Không có quyền.",
      });
    }

    const day = order.days.find(
      (item) =>
        moment(item.date)
          .tz("Asia/Ho_Chi_Minh")

          .format("YYYY-MM-DD") === date,
    );

    if (!day) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy ngày.",
      });
    }

    if (!day.received) {
      return res.status(400).json({
        success: false,

        message: "Bạn chưa nhận suất ăn.",
      });
    }

    if (day.review) {
      return res.status(400).json({
        success: false,

        message: "Bạn đã đánh giá.",
      });
    }

    const uploadedImage = req.file ? await uploadReviewImage(req.file) : null;

    day.review = {
      rating,

      comment,

      image: uploadedImage?.image || "",

      imagePublicId: uploadedImage?.imagePublicId || "",

      createdAt: new Date(),
    };

    await order.save();

    return res.json({
      success: true,

      message: "Đánh giá thành công.",
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Danh sách đánh giá (Admin)
// ===========================================

exports.getReviews = async (req, res) => {
  try {
    const { week, date } = req.query;

    const filter = {};

    const userFilter = {};

    if (week) {
      filter.week = week;
    }

    if (req.user.role === "admin_kitchen") {
      userFilter.kitchen = req.user.kitchen;
    }

    const users = await User.find(userFilter).select("_id");

    if (req.user.role === "admin_kitchen") {
      filter.user = {
        $in: users.map((user) => user._id),
      };
    }

    const orders = await Order.find(filter)

      .populate(
        "user",

        "employeeId name email kitchen",
      )

      .sort({
        createdAt: -1,
      });

    const reviews = [];

    for (const order of orders) {
      for (const day of order.days) {
        if (!day.review) {
          continue;
        }

        const reviewDate = moment(day.date)
          .tz("Asia/Ho_Chi_Minh")

          .format("YYYY-MM-DD");

        if (date && reviewDate !== date) {
          continue;
        }

        reviews.push({
          orderId: order._id,

          week: order.week,

          date: reviewDate,

          employeeId: order.user.employeeId,

          name: order.user.name,

          email: order.user.email,

          kitchen: order.user.kitchen,

          rating: day.review.rating,

          meals: [
            ...(day.mains || []).map((item) => ({
              name: item.name,
              quantity: item.quantity || 1,
            })),
            ...(day.drink ? [{ name: day.drink.name, quantity: 1 }] : []),
            ...(day.soup ? [{ name: day.soup.name, quantity: 1 }] : []),
          ],

          comment: day.review.comment,

          image: day.review.image || "",

          createdAt: day.review.createdAt,
        });
      }
    }

    reviews.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return res.json({
      success: true,

      data: reviews,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

// ===========================================
// Chi tiết Order
// ===========================================

exports.getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findById(id)

      .populate(
        "user",

        "employeeId name email kitchen",
      )

      .populate(
        "menu",

        "week year status days deadline openTime guestType mealStructure",
      );

    if (!order) {
      return res.status(404).json({
        success: false,

        message: "Không tìm thấy Order.",
      });
    }

    // User chỉ xem được đơn của mình

    if (
      req.user.role === "guest" &&
      String(order.user._id) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "Không có quyền.",
      });
    }

    if (
      req.user.role === "admin_kitchen" &&
      order.user.kitchen !== req.user.kitchen
    ) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền xem đơn của bếp khác.",
      });
    }

    return res.json({
      success: true,

      data: order,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,

      message: err.message,
    });
  }
};

exports.getAllOrders = async (req, res) => {
  try {
    const { week, status, date } = req.query;
    const filter = {};

    if (week) {
      filter.week = week;
    }

    if (status) {
      filter.status = status;
    }

    if (date) {
      if (!moment(date, "YYYY-MM-DD", true).isValid()) {
        return res.json({ success: true, data: [] });
      }

      const startOfDay = moment.tz(date, "YYYY-MM-DD", "Asia/Ho_Chi_Minh");
      const endOfDay = startOfDay.clone().add(1, "day");

      // Lọc ngay tại MongoDB nhưng vẫn trả đủ 6 ngày để cửa sổ xem chi tiết
      // và các thao tác hiện tại tiếp tục hoạt động như trước.
      filter.days = {
        $elemMatch: {
          date: {
            $gte: startOfDay.toDate(),
            $lt: endOfDay.toDate(),
          },
          $or: [
            { "mains.0": { $exists: true } },
            { drink: { $ne: null } },
            { soup: { $ne: null } },
          ],
        },
      };
    }

    if (req.user.role === "admin_kitchen") {
      const users = await User.find({ kitchen: req.user.kitchen })
        .select("_id")
        .lean();
      const userIds = users.map((user) => user._id);
      filter.user = { $in: userIds };
    }

    const orders = await Order.find(filter)
      .populate("user", "employeeId name email kitchen")
      .populate("menu", "week year")
      .select("-qrToken")
      .sort({ createdAt: -1 })
      .lean();

    const result = orders
      .map((order) => {
        let selectedDay = null;

        if (date) {
          selectedDay = order.days.find(
            (day) =>
              moment(day.date).tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD") ===
              date,
          );
        }

        // Nếu chọn ngày nhưng không có ngày tương ứng
        if (date && !selectedDay) {
          return null;
        }

        // Không đăng ký suất ăn hôm đó -> bỏ khỏi danh sách
        if (
          date &&
          selectedDay &&
          selectedDay.mains.length === 0 &&
          !selectedDay.drink &&
          !selectedDay.soup
        ) {
          return null;
        }

        return {
          ...order,
          selectedDay,
        };
      })
      .filter(Boolean)
      .sort(
        (a, b) =>
          Number(b.selectedDay?.received) - Number(a.selectedDay?.received),
      );

    return res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// ===========================================
// Danh sách người đã đặt món trong tuần chứa ngày được chọn
// ===========================================

exports.getWeekSummary = async (req, res) => {
  try {
    const { date } = req.query;

    if (!date || !moment(date, "YYYY-MM-DD", true).isValid()) {
      return res.status(400).json({
        success: false,
        message: "Ngày cần xem không hợp lệ.",
      });
    }

    const startOfWeek = moment
      .tz(date, "YYYY-MM-DD", "Asia/Ho_Chi_Minh")
      .startOf("isoWeek");
    const startOfNextWeek = startOfWeek.clone().add(1, "week");

    const filter = {
      status: "ordered",
      days: {
        $elemMatch: {
          date: {
            $gte: startOfWeek.toDate(),
            $lt: startOfNextWeek.toDate(),
          },
        },
      },
    };

    if (req.user.role === "admin_kitchen") {
      const users = await User.find({ kitchen: req.user.kitchen }).select("_id");
      filter.user = { $in: users.map((user) => user._id) };
    }

    const orders = await Order.find(filter)
      .populate("user", "employeeId name email kitchen")
      .populate("menu", "week year status days deadline openTime")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      data: {
        weekStart: startOfWeek.format("YYYY-MM-DD"),
        weekEnd: startOfWeek.clone().add(4, "days").format("YYYY-MM-DD"),
        orders,
      },
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// ===========================================
// Xóa vĩnh viễn một order (chỉ admin)
// ===========================================

exports.deleteOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).populate(
      "user",
      "name email kitchen",
    );

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy đơn.",
      });
    }

    if (
      req.user.role === "admin_kitchen" &&
      order.user?.kitchen !== req.user.kitchen
    ) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền xóa đơn của nhân viên bếp khác.",
      });
    }

    await order.deleteOne();

    return res.json({
      success: true,
      message: "Đã xóa order của nhân viên.",
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

const normalizeEmployeeIds = (value) => [
  ...new Set(
    (Array.isArray(value) ? value : [])
      .map((item) => String(item).trim().toUpperCase())
      .filter(Boolean),
  ),
];

const prepareBulkCancel = async ({ menuId, dates, employeeIds }) => {
  const requestedIds = normalizeEmployeeIds(employeeIds);

  if (!menuId || requestedIds.length === 0 || !Array.isArray(dates) || dates.length === 0) {
    const error = new Error("Vui lòng chọn menu, ngày và nhập mã nhân viên.");
    error.status = 400;
    throw error;
  }

  const menu = await Menu.findById(menuId);

  if (!menu || menu.status !== "published") {
    const error = new Error("Không tìm thấy menu đã Publish.");
    error.status = 404;
    throw error;
  }

  const menuDates = new Set(
    menu.days.map((day) =>
      moment(day.date).tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD"),
    ),
  );
  const selectedDates = [...new Set(dates.map((date) => String(date)))];

  if (selectedDates.some((date) => !menuDates.has(date))) {
    const error = new Error("Ngày được chọn không thuộc menu này.");
    error.status = 400;
    throw error;
  }

  const allGuests = await User.find({ role: "guest", guestType: menu.guestType }).select(
    "employeeId name email kitchen",
  );
  const usersByEmployeeId = new Map(
    allGuests.map((user) => [String(user.employeeId).trim().toUpperCase(), user]),
  );
  const matchedUsers = requestedIds
    .map((employeeId) => usersByEmployeeId.get(employeeId))
    .filter(Boolean);
  const missingEmployeeIds = requestedIds.filter(
    (employeeId) => !usersByEmployeeId.has(employeeId),
  );

  const orders = await Order.find({
    menu: menu._id,
    user: { $in: matchedUsers.map((user) => user._id) },
    status: "ordered",
  }).populate("user", "employeeId name email kitchen");
  const orderUserIds = new Set(orders.map((order) => String(order.user?._id)));
  const noOrderEmployeeIds = matchedUsers
    .filter((user) => !orderUserIds.has(String(user._id)))
    .map((user) => user.employeeId);
  const selectedDateSet = new Set(selectedDates);
  const affectedOrders = [];
  const receivedDays = [];

  for (const order of orders) {
    const affectedDates = [];

    for (const day of order.days) {
      const date = moment(day.date)
        .tz("Asia/Ho_Chi_Minh")
        .format("YYYY-MM-DD");

      if (!selectedDateSet.has(date)) continue;

      if (hasAnyReceivedPeriod(day)) {
        receivedDays.push({
          employeeId: order.user?.employeeId,
          name: order.user?.name,
          date,
        });
        continue;
      }

      if (day.mains.length > 0 || day.drink || day.soup) {
        affectedDates.push(date);
      }
    }

    if (affectedDates.length > 0) {
      affectedOrders.push({ order, affectedDates });
    }
  }

  return {
    menu,
    selectedDates,
    requestedIds,
    missingEmployeeIds,
    noOrderEmployeeIds,
    receivedDays,
    affectedOrders,
  };
};

const bulkCancelResponse = (context) => ({
  menu: {
    _id: context.menu._id,
    week: context.menu.week,
    year: context.menu.year,
  },
  dates: context.selectedDates,
  requestedCount: context.requestedIds.length,
  affectedCount: context.affectedOrders.length,
  affectedUsers: context.affectedOrders.map(({ order, affectedDates }) => ({
    employeeId: order.user?.employeeId,
    name: order.user?.name,
    email: order.user?.email,
    kitchen: order.user?.kitchen,
    dates: affectedDates,
  })),
  missingEmployeeIds: context.missingEmployeeIds,
  noOrderEmployeeIds: context.noOrderEmployeeIds,
  receivedDays: context.receivedDays,
});

exports.getBulkCancelOptions = async (req, res) => {
  try {
    const menus = await Menu.find({ status: "published" })
      .sort({ createdAt: -1 })
      .limit(6)
      .select("week year guestType days.date");

    return res.json({ success: true, data: menus });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.searchBulkCancelUsers = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();

    if (search.length < 2) {
      return res.json({ success: true, data: [] });
    }

    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escapedSearch, "i");
    const users = await User.find({
      role: "guest",
      $or: [{ name: pattern }, { email: pattern }, { employeeId: pattern }],
    })
      .select("employeeId name email kitchen")
      .sort({ name: 1 })
      .limit(20);

    return res.json({ success: true, data: users });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.previewBulkCancel = async (req, res) => {
  try {
    const context = await prepareBulkCancel(req.body);
    return res.json({ success: true, data: bulkCancelResponse(context) });
  } catch (err) {
    console.error(err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.bulkCancelOrderDays = async (req, res) => {
  try {
    const context = await prepareBulkCancel(req.body);
    const selectedDateSet = new Set(context.selectedDates);
    const operations = context.affectedOrders.map(({ order }) => {
      const days = order.days.map((day) => {
        const value = day.toObject();
        const date = moment(day.date)
          .tz("Asia/Ho_Chi_Minh")
          .format("YYYY-MM-DD");

        if (selectedDateSet.has(date) && !hasAnyReceivedPeriod(day)) {
          value.mains = [];
          value.drink = null;
          value.soup = null;
        }

        return value;
      });

      return {
        updateOne: {
          filter: { _id: order._id },
          update: {
            $set: {
              days,
              status: hasSelectedMeal(days) ? "ordered" : "cancelled",
            },
          },
        },
      };
    });

    if (operations.length > 0) {
      await Order.bulkWrite(operations);
    }

    return res.json({
      success: true,
      message: `Đã hủy món theo ngày cho ${operations.length} nhân viên.`,
      data: bulkCancelResponse(context),
    });
  } catch (err) {
    console.error(err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.getAvailableUsers = async (req, res) => {
  try {
    const menus = await Menu.find({
      status: "published",
    })
      .sort({ createdAt: -1 })
      .limit(6);

    if (menus.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Chưa có Menu Publish.",
      });
    }

    const menu = req.query.menuId
      ? menus.find((item) => String(item._id) === String(req.query.menuId))
      : menus[0];

    if (!menu) {
      return res.status(404).json({
        success: false,
        message: "Menu không thuộc 2 menu đã Publish gần nhất.",
      });
    }

    const userFilter = {
      role: "guest",
      guestType: menu.guestType,
    };

    // Admin bếp
    if (req.user.role === "admin_kitchen") {
      userFilter.kitchen = req.user.kitchen;
    }

    const users = await User.find(userFilter)
      .select("employeeId name email kitchen guestType")
      .sort({
        employeeId: 1,
      });

    const orderedUsers = await Order.find({
      menu: menu._id,
      status: "ordered",
      days: {
        $elemMatch: {
          $or: [
            { "mains.0": { $exists: true } },
            { drink: { $ne: null } },
            { soup: { $ne: null } },
          ],
        },
      },
    }).select("user");

    const orderedIds = new Set(orderedUsers.map((item) => String(item.user)));

    const result = users.filter((user) => !orderedIds.has(String(user._id)));

    const menuOptions = menus.map((item) => ({
      _id: item._id,
      week: item.week,
      year: item.year,
      guestType: item.guestType,
    }));

    return res.json({
      success: true,
      data: {
        menu,
        menus: menuOptions,
        users: result,
      },
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.createManualOrder = async (req, res) => {
  try {
    const { userId, menuId, days } = req.body;

    if (!userId || !menuId || !days) {
      return res.status(400).json({
        success: false,
        message: "Thiếu dữ liệu.",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy User.",
      });
    }

    if (req.user.role === "admin_kitchen") {
      return res.status(403).json({
        success: false,
        message: "Admin bếp không được phép đặt hộ.",
      });
    }

    const menu = await Menu.findById(menuId);

    if (!menu) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy Menu.",
      });
    }

    if (user.role === "guest" && menu.guestType !== (user.guestType === "expert" ? "expert" : "employee")) {
      return res.status(400).json({ success: false, message: "Menu không dành cho nhóm user đã chọn." });
    }

    if (menu.status !== "published") {
      return res.status(400).json({
        success: false,
        message: "Menu chưa Publish.",
      });
    }

    const existed = await Order.findOne({
      user: user._id,
      week: menu.week,
    });

    const orderDays = buildOrderDays(menu, days);

    const order = await saveNewOrCancelledOrder({
      existingOrder: existed,
      userId: user._id,
      menu,
      days: orderDays,
    });

    if (!order) {
      return res.status(400).json({
        success: false,
        message: "Nhân viên đã đặt món.",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Đặt món thành công.",
      data: order,
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.manualCheckin = async (req, res) => {
  try {
    const { orderId, date } = req.body;

    if (!orderId || !date) {
      return res.status(400).json({
        success: false,
        message: "Thiếu thông tin.",
      });
    }

    const order = await Order.findOne({
      _id: orderId,
      status: "ordered",
    }).populate("user", "name email kitchen employeeId guestType");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy đơn.",
      });
    }

    // Admin bếp chỉ được check-in người cùng bếp
    if (
      req.user.role === "admin_kitchen" &&
      order.user.kitchen !== req.user.kitchen
    ) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền check-in nhân viên bếp khác.",
      });
    }

    const targetDate = moment(date).tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD");

    const day = order.days.find(
      (d) =>
        moment(d.date).tz("Asia/Ho_Chi_Minh").format("YYYY-MM-DD") ===
        targetDate,
    );

    if (!day) {
      return res.status(400).json({
        success: false,
        message: "Không tìm thấy suất ăn của ngày này.",
      });
    }

    const mealPeriod = getMealPeriodAt(new Date(), order.user.guestType);

    if (!mealPeriod) {
      return res.status(400).json({
        success: false,
        message: "Chỉ có thể check-in trong khung giờ phục vụ.",
      });
    }

    const mealData = getMealsForPeriod(day, mealPeriod, order.user.guestType);
    const hasMeal =
      mealData.mains.length > 0 || mealData.drink || mealData.soup;

    if (!hasMeal) {
      return res.status(400).json({
        success: false,
        message: mealPeriod === "breakfast"
          ? "Nhân viên không đăng ký suất ăn buổi sáng."
          : mealPeriod === "lunch"
            ? "Nhân viên không đăng ký suất ăn buổi trưa."
            : "Nhân viên không đăng ký suất ăn buổi chiều.",
      });
    }

    if (isPeriodReceived(day, mealPeriod, order.user.guestType)) {
      return res.status(409).json({
        success: false,
        message: mealPeriod === "breakfast"
          ? "Nhân viên đã nhận suất ăn buổi sáng."
          : mealPeriod === "lunch"
            ? "Nhân viên đã nhận suất ăn buổi trưa."
            : "Nhân viên đã nhận suất ăn buổi chiều.",
      });
    }

    const receivedAt = new Date();
    markPeriodReceived(day, mealPeriod, receivedAt, order.user.guestType);

    await order.save();

    const io = req.app.get("io");

    io.emit("checkin-success", {
      orderId: order._id,
      employee: {
        name: order.user.name,
        email: order.user.email,
        kitchen: order.user.kitchen,
        employeeId: order.user.employeeId,
      },
      receivedAt,
      mealPeriod,
      ...mealData,
    });

    return res.json({
      success: true,
      message: "Check-in thành công.",
      data: {
        receivedAt,
        mealPeriod,
      },
    });
  } catch (err) {
    console.error(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};
