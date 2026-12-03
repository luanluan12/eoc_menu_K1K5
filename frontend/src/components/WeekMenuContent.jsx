import { useEffect, useState } from "react";

import DayTabs from "./DayTabs";
import OrderNotice from "./OrderNotice";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { useTranslation } from "react-i18next";
import { Check, CookingPot, CupSoda, Soup, UtensilsCrossed } from "lucide-react";

const LEGACY_MEAL_STRUCTURE = [
  { id: "lunch", label: "Buổi trưa", labelEn: "Lunch", required: true, options: [{ id: "rice" }, { id: "vegetarian" }, { id: "noodles" }, { id: "soup" }] },
  { id: "dinner", label: "Buổi chiều", labelEn: "Afternoon", required: false, options: [{ id: "rice" }, { id: "vegetarian" }, { id: "noodles" }, { id: "soup" }] },
];
const LEGACY_EXPERT_MEAL_STRUCTURE = [
  { id: "breakfast", label: "Buổi sáng", labelEn: "Breakfast", required: false, autoSelect: true, options: [{ id: "breakfast", label: "Thực đơn sáng", labelEn: "Breakfast menu" }] },
  { id: "lunch", label: "Buổi trưa", labelEn: "Lunch", required: true, options: [{ id: "rice" }, { id: "vegetarian" }, { id: "noodles" }, { id: "soup" }] },
];
const CATEGORY_ICONS = { rice: CookingPot, rice_1: CookingPot, rice_2: CookingPot, main_1: CookingPot, main_2: CookingPot, vegetarian: UtensilsCrossed, stir_fry: UtensilsCrossed, stir_fry_1: UtensilsCrossed, stir_fry_2: UtensilsCrossed, savory_stir_fry: UtensilsCrossed, noodles: CupSoda, soup: Soup, porridge: Soup, breakfast: CupSoda };

function getExpertMenuFoods(items = [], category) {
  if (!Array.isArray(items) || items.length !== 1 || !["main_1", "main_2"].includes(category)) return items || [];
  const dish = items[0];
  const name = typeof dish === "string" ? dish : dish?.name || "";
  const names = name.split(/\s+\+\s+/).map((part) => part.trim()).filter(Boolean);
  if (names.length < 2) return items;
  const nameEn = typeof dish === "string" ? "" : dish.nameEn || "";
  const namesEn = nameEn.split(/\s+\+\s+/).map((part) => part.trim()).filter(Boolean);
  return names.map((part, index) => ({
    ...(typeof dish === "object" ? dish : {}),
    _id: `${dish?._id || category}-part-${index}`,
    name: part,
    nameEn: namesEn[index] || "",
  }));
}

function getMealStructure(menu) {
  const structure = Array.isArray(menu?.mealStructure) && menu.mealStructure.length
    ? menu.mealStructure
    : menu?.guestType === "expert" ? LEGACY_EXPERT_MEAL_STRUCTURE : LEGACY_MEAL_STRUCTURE;
  if (menu?.guestType !== "expert") return structure;

  const lunch = structure.find((period) => period.id === "lunch");
  const sourceOptions = lunch?.options || [];
  const lunchMealIds = (menu.days || []).flatMap((day) => Object.keys(day.meals?.lunch || {}));
  const hasExpertMenus = ["main_1", "main_2"].some((id) => sourceOptions.some((option) => option.id === id) || lunchMealIds.includes(id));
  if (!hasExpertMenus) return structure;

  const optionsById = new Map(sourceOptions.map((option) => [option.id, option]));
  const optionIds = new Set([...sourceOptions.map((option) => option.id), ...lunchMealIds]);
  const lunchOptions = ["main_1", "main_2", "stir_fry", "soup", "vegetarian"]
    .filter((id) => optionIds.has(id) || ["main_1", "main_2"].includes(id))
    .map((id) => {
      const option = optionsById.get(id) || { id };
      if (id === "main_1" || id === "main_2") {
        return { ...option, label: id === "main_1" ? "Thực đơn 1" : "Thực đơn 2", choiceGroup: "main", autoSelect: false };
      }
      if (id === "stir_fry" || id === "soup") return { ...option, autoSelect: true, choiceGroup: undefined };
      return { ...option, autoSelect: false, choiceGroup: undefined };
    });
  const normalizedLunch = {
    ...(lunch || { id: "lunch", label: "Buổi trưa", labelEn: "Lunch", required: true }),
    required: true,
    choiceGroups: [{ id: "main", label: "Thực đơn", labelEn: "Menu", required: true }],
    options: lunchOptions,
  };
  return structure.some((period) => period.id === "lunch")
    ? structure.map((period) => period.id === "lunch" ? normalizedLunch : period)
    : [...structure, normalizedLunch];
}

function getMealsForDisplay(day, mealStructure = LEGACY_MEAL_STRUCTURE) {
  const flexible = day?.meals || {};
  const legacyMeals = {
    lunch: {
      rice: (day?.mains || []).filter((dish) => !dish.vegetarian),
      vegetarian: (day?.mains || []).filter((dish) => dish.vegetarian),
      noodles: day?.drinks || [],
      soup: day?.soups || [],
    },
    dinner: { rice: [], vegetarian: [], noodles: [], soup: [] },
  };

  return Object.fromEntries(mealStructure.map(({ id: period, options = [] }) => {
    const flexiblePeriod = flexible[period] || {};
    const legacyPeriod = legacyMeals[period] || {};
    const categories = new Set([...Object.keys(legacyPeriod), ...Object.keys(flexiblePeriod), ...options.map(({ id }) => id)]);
    const meals = Object.fromEntries([...categories].map((category) => {
      const currentDishes = flexiblePeriod[category];
      const legacyDishes = legacyPeriod[category];
      return [category, Array.isArray(currentDishes) && currentDishes.length > 0
        ? currentDishes
        : Array.isArray(legacyDishes) ? legacyDishes : []];
    }));
    return [period, meals];
  }));
}

function makeOrderDays(menuDays = [], initialOrder = null, mealStructure = LEGACY_MEAL_STRUCTURE) {
  return menuDays.map((day, index) => {
    const existing = initialOrder?.days?.find((orderDay) =>
      new Date(orderDay.date).toDateString() === new Date(day.date).toDateString(),
    ) || initialOrder?.days?.[index];
    let savedMains = (existing?.mains || []).map((item) => ({
      ...item,
      mealPeriod: item.mealPeriod || "lunch",
      category: item.category || (item.vegetarian ? "vegetarian" : "rice"),
      quantity: 1,
    }));
    for (const { id: period, options, choiceGroups } of mealStructure) {
      if (!choiceGroups?.length) continue;
      for (const option of options.filter((item) => item.autoSelect)) {
        for (const dish of day.meals?.[period]?.[option.id] || []) {
          if (!dish?.name?.trim()) continue;
          if (savedMains.some((item) => item.mealPeriod === period && item.category === option.id && item.dishId === dish._id)) continue;
          savedMains.push({ dishId: dish._id, name: dish.name, nameEn: dish.nameEn || "", image: dish.image || "", quantity: 1, mealPeriod: period, category: option.id, categoryLabel: option.label });
        }
      }
    }
    if (savedMains.length === 0 && (existing?.drink || existing?.soup)) {
      const legacyDish = existing.drink || existing.soup;
      savedMains.push({ ...legacyDish, category: existing.drink ? "noodles" : "soup", mealPeriod: "lunch", quantity: 1 });
    }
    const selections = Object.fromEntries(mealStructure.map(({ id: period, options, autoSelect, choiceGroups }) => {
      if (choiceGroups?.length) {
        const savedSelection = existing?.selections?.[period];
        const manualOptions = options.filter((option) => !option.choiceGroup && !option.autoSelect);
        const inferredAlternative = savedMains.find((item) => item.mealPeriod === period && manualOptions.some((option) => option.id === item.category))?.category;
        if (typeof savedSelection === "string" && manualOptions.some((option) => option.id === savedSelection)) return [period, savedSelection];
        if (inferredAlternative) return [period, inferredAlternative];
        const periodSelections = {};
        for (const group of choiceGroups) {
          const inferred = savedMains.find((item) => item.mealPeriod === period && options.some((option) => option.choiceGroup === group.id && option.id === item.category))?.category;
          const saved = typeof savedSelection === "object" ? savedSelection[group.id] : null;
          if (saved || inferred) periodSelections[group.id] = saved || inferred;
        }
        return [period, periodSelections];
      }
      const savedPeriodSelection = existing?.selections?.[period];
      const skipAutomaticMeal = period === "breakfast" && savedPeriodSelection === "__skip__";
      const availableOptions = options.filter(({ id }) => (day.meals?.[period]?.[id] || []).length > 0);
      const autoOption = autoSelect && !skipAutomaticMeal ? availableOptions[0]?.id : null;
      const selection = skipAutomaticMeal ? "__skip__" : autoOption
        || savedPeriodSelection
        || savedMains.find((item) => item.mealPeriod === period)?.category
        || null;
      return [period, selection];
    }));
    savedMains = mealStructure.flatMap(({ id: period, options, choiceGroups }) => {
      if (choiceGroups?.length) {
        const periodSelection = selections[period];
        if (typeof periodSelection === "string") {
          return savedMains.filter((item) => item.mealPeriod === period && item.category === periodSelection);
        }
        const selected = Object.values(periodSelection || {});
        const automatic = options.filter((option) => option.autoSelect).map(({ id }) => id);
        const riceSelected = selected.some(Boolean);
        return savedMains.filter((item) => item.mealPeriod === period && (selected.includes(item.category) || (riceSelected && automatic.includes(item.category))));
      }
      const category = selections[period];
      return category ? savedMains.filter((item) => item.mealPeriod === period && item.category === category) : [];
    });
    return {
      date: day.date,
      mains: savedMains,
      selections,
      drink: null,
      soup: null,
    };
  });
}

function WeekMenuContent({
  menu,
  initialOrder = null,
  onSubmit,
  submitText = "submit_order",
  editable = true,
  isReadonly = false,
  isManualOrder = false,
  isAdminEdit = false,
}) {
  const [currentDay, setCurrentDay] = useState(0);
  const [orders, setOrders] = useState([]);
  const [activeCategoryByPeriod, setActiveCategoryByPeriod] = useState({});
  const [activeChoiceGroupByPeriod, setActiveChoiceGroupByPeriod] = useState({});
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const [loading, setLoading] = useState(false);

  const isDayCompleted = (index) => {
    const order = orders[index];

    if (!order) return false;

    const requiredPeriods = getMealStructure(menu).filter((period) => period.required);
    if (!requiredPeriods.length) return order.mains.length > 0 || !!order.drink || !!order.soup;

    return requiredPeriods.every((period) => {
      const selection = order.selections?.[period.id];
      if (typeof selection === "string" && selection) return true;

      const requiredGroups = (period.choiceGroups || []).filter((group) => group.required);
      if (requiredGroups.length) return requiredGroups.every((group) => Boolean(selection?.[group.id]));

      return Boolean(selection) || order.mains.some((item) => item.mealPeriod === period.id);
    });
  };

  const isDayClosed = Boolean(menu?.days?.[currentDay]?.orderingClosed);

  // =========================
  // Init Order
  // =========================

  useEffect(() => {
    if (!menu) return;
    setOrders(makeOrderDays(menu.days, initialOrder, getMealStructure(menu)));
  }, [menu, initialOrder]);

  if (!menu) return null;

  const day = menu.days[currentDay];
  const mealStructure = getMealStructure(menu);
  const displayedMeals = getMealsForDisplay(day, mealStructure);

  const handleDayChange = (nextDayIndex) => {
    setCurrentDay(nextDayIndex);
    const nextOrder = orders[nextDayIndex];
    const nextActiveCategories = {};
    const nextActiveChoiceGroups = {};

    mealStructure.forEach((periodConfig) => {
      const { id: period, options = [], choiceGroups = [] } = periodConfig;
      const categoryViews = [
        { id: "rice", optionIds: options.filter((option) => option.choiceGroup || option.autoSelect).map(({ id }) => id) },
        { id: "vegetarian", optionIds: options.filter((option) => option.id === "vegetarian").map(({ id }) => id) },
        { id: "noodles", optionIds: options.filter((option) => option.id === "noodles").map(({ id }) => id) },
        { id: "soup", optionIds: options.filter((option) => option.id === "porridge").map(({ id }) => id) },
      ].filter((category) => category.optionIds.length > 0);
      const selection = nextOrder?.selections?.[period];
      const selectedCategories = typeof selection === "string"
        ? [selection]
        : selection && typeof selection === "object"
          ? Object.values(selection).filter((value) => typeof value === "string")
          : [];
      const savedCategory = selectedCategories[0]
        || nextOrder?.mains.find((item) => item.mealPeriod === period)?.category;
      const savedView = categoryViews.find((view) => view.optionIds.includes(savedCategory));
      nextActiveCategories[period] = savedView?.id || categoryViews[0]?.id || "rice";

      const savedGroup = choiceGroups.find((group) => selectedCategories.some((category) =>
        options.some((option) => option.id === category && option.choiceGroup === group.id),
      ));
      if (savedGroup) nextActiveChoiceGroups[period] = savedGroup.id;
    });

    setActiveCategoryByPeriod(nextActiveCategories);
    setActiveChoiceGroupByPeriod(nextActiveChoiceGroups);
  };

  const selectOption = (period, category, choiceGroup = null) => {
    setOrders((current) => current.map((orderDay, index) => {
      if (index !== currentDay) return orderDay;
      const alreadySelected = orderDay.selections?.[period] === category;
      const periodConfig = mealStructure.find((item) => item.id === period);
      if (periodConfig?.autoSelect && !periodConfig.choiceGroups?.length) return orderDay;
      const currentSelection = orderDay.selections?.[period];
      if (choiceGroup) {
        const currentGroupSelections = currentSelection && typeof currentSelection === "object" ? currentSelection : {};
        // A required choice group is radio-style: clicking its option selects it,
        // and clicking the already selected option must not clear the selection.
        const nextCategory = category;
        const autoCategories = (periodConfig?.options || []).filter((option) => option.autoSelect).map((option) => option.id);
        const otherGroupCategories = Object.entries(currentGroupSelections)
          .filter(([groupId]) => groupId !== choiceGroup)
          .map(([, selectedCategory]) => selectedCategory);
        const otherPeriodSelections = orderDay.mains.filter((item) =>
          item.mealPeriod !== period || autoCategories.includes(item.category) || otherGroupCategories.includes(item.category),
        );
        const groupDishes = nextCategory
          ? (displayedMeals[period]?.[nextCategory] || []).filter((dish) => (typeof dish === "string" ? dish.trim() : dish?.name?.trim())).map((dish) => ({
            dishId: dish._id, name: dish.name || dish, nameEn: dish.nameEn || "", image: dish.image || "", quantity: 1, mealPeriod: period, category: nextCategory,
          }))
          : [];
        return {
          ...orderDay,
          mains: [...otherPeriodSelections, ...groupDishes],
          selections: { ...(orderDay.selections || {}), [period]: { ...currentGroupSelections, [choiceGroup]: nextCategory } },
        };
      }
      const nextCategory = alreadySelected ? null : category;
      const otherPeriodSelections = orderDay.mains.filter((item) => item.mealPeriod !== period);
      const groupDishes = nextCategory
        ? (displayedMeals[period]?.[nextCategory] || [])
          .filter((dish) => (typeof dish === "string" ? dish.trim() : dish?.name?.trim()))
          .map((dish) => ({
            dishId: dish._id,
            name: dish.name || dish,
            nameEn: dish.nameEn || "",
            image: dish.image || "",
            quantity: 1,
            mealPeriod: period,
            category: nextCategory,
          }))
        : [];
      return {
        ...orderDay,
        mains: [...otherPeriodSelections, ...groupDishes],
        selections: { ...(orderDay.selections || {}), [period]: nextCategory },
      };
    }));
  };

  const toggleBreakfastSkip = () => {
    const period = "breakfast";
    const breakfastOption = mealStructure.find((item) => item.id === period)?.options?.find((option) => option.autoSelect)
      || mealStructure.find((item) => item.id === period)?.options?.[0];
    const skipping = orders[currentDay]?.selections?.[period] !== "__skip__";
    const breakfastDishes = skipping ? [] : (displayedMeals[period]?.[breakfastOption?.id] || [])
      .filter((dish) => typeof dish === "string" ? dish.trim() : dish?.name?.trim())
      .map((dish) => ({
        dishId: dish?._id,
        name: typeof dish === "string" ? dish : dish.name,
        nameEn: typeof dish === "string" ? "" : dish.nameEn || "",
        image: typeof dish === "string" ? "" : dish.image || "",
        quantity: 1,
        mealPeriod: period,
        category: breakfastOption?.id,
        categoryLabel: breakfastOption?.label,
      }));
    setOrders((current) => current.map((orderDay, index) => index !== currentDay ? orderDay : ({
      ...orderDay,
      mains: [...orderDay.mains.filter((item) => item.mealPeriod !== period), ...breakfastDishes],
      selections: { ...(orderDay.selections || {}), [period]: skipping ? "__skip__" : breakfastOption?.id || null },
    })));
  };

  const formatDateTime = (date) => {
    if (!date) return "";

    const locale = i18n.language === "en" ? "en-US" : "vi-VN";

    return new Date(date).toLocaleString(locale);
  };

  const handleSubmit = async () => {
    if (!editable) return;

    if (!onSubmit) return;

    const hasPeriodSelection = (index, periodConfig) => {
      const orderDay = orders[index];
      if (!orderDay) return false;
      const { id: period, options = [], choiceGroups = [] } = periodConfig;
      const selection = orderDay.selections?.[period];
      if (choiceGroups.length) {
        const manualOptions = options.filter((option) => !option.choiceGroup && !option.autoSelect);
        if (typeof selection === "string" && manualOptions.some((option) => option.id === selection)) return true;
        const hasManualDish = orderDay.mains.some((item) => (item.mealPeriod || "lunch") === period
          && manualOptions.some((option) => option.id === item.category));
        if (hasManualDish) return true;
        const requiredGroups = choiceGroups.filter((group) => group.required);
        return requiredGroups.length
          ? requiredGroups.every((group) => Boolean(selection?.[group.id]))
          : choiceGroups.some((group) => Boolean(selection?.[group.id]));
      }
      if (periodConfig.autoSelect) return true;
      const manualOptions = options.filter((option) => !option.autoSelect);
      return manualOptions.some((option) => option.id === selection)
        || orderDay.mains.some((item) => (item.mealPeriod || "lunch") === period
          && manualOptions.some((option) => option.id === item.category));
    };

    const missingPeriods = mealStructure
      .filter((period) => !period.autoSelect)
      .map((period) => ({ ...period, missingDayIndices: menu.days
        .map((menuDay, index) => ({ menuDay, index }))
        .filter(({ menuDay, index }) => !menuDay.orderingClosed && !hasPeriodSelection(index, period))
        .map(({ index }) => index) }))
      .filter((period) => period.missingDayIndices.length > 0);

    if (missingPeriods.length) {
      const locale = i18n.language === "en" ? "en-US" : "vi-VN";
      const missingDatesByPeriod = missingPeriods.map((periodConfig) => {
        const periodLabel = i18n.language === "en"
          ? periodConfig.labelEn || periodConfig.label
          : periodConfig.label.replace(/^Buổi\s+/i, "");
        const missingDates = periodConfig.missingDayIndices.map((index) => {
          const date = new Date(menu.days[index].date);
          const label = Number.isNaN(date.getTime())
            ? String(menu.days[index].date || "")
            : new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "numeric" }).format(date);
          const escapedLabel = label.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
          return `<span class="missing-days-date">${escapedLabel}</span>`;
        }).join("");
        const escapedPeriodLabel = periodLabel.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
        return `<section class="missing-days-period"><h3>${escapedPeriodLabel}</h3><div class="missing-days-date-list">${missingDates}</div></section>`;
      }).join("");
      const confirmation = await Swal.fire({
        icon: "warning",
        title: t("confirm_order_title"),
        html: `<div class="missing-days-content"><p class="missing-days-intro">${t("confirm_order_content")}</p><div class="missing-days-periods">${missingDatesByPeriod}</div><p class="missing-days-warning">${t("confirm_order_warning")}</p></div>`,
        width: 680,
        padding: "30px",
        showCancelButton: true,
        confirmButtonText: t("confirm_order"),
        cancelButtonText: t("go_back"),
        confirmButtonColor: "#f97316",
        cancelButtonColor: "#64748b",
        customClass: {
          popup: "missing-days-popup",
          htmlContainer: "missing-days-html-container",
          actions: "missing-days-actions",
          confirmButton: "missing-days-confirm-button",
          cancelButton: "missing-days-cancel-button",
        },
        reverseButtons: true,
        focusCancel: true,
      });
      if (!confirmation.isConfirmed) return;
    }

    try {
      setLoading(true);

      const success = await onSubmit(orders);
      // Clear the blocking overlay before showing the success dialog. Keeping
      // it open until the dialog is dismissed hides that dialog underneath it.
      setLoading(false);

      if (!success) return;

      if (isAdminEdit) {
        return;
      }

      if (isManualOrder) {
        await Swal.fire({
          icon: "success",
          title: "🎉 Đặt hộ thành công",
          text: "Đã tạo đơn đặt món cho nhân viên.",
          confirmButtonText: "Đóng",
          confirmButtonColor: "#f97316",
        });

        return;
      }

      await Swal.fire({
        icon: "success",
        title: `🎉 ${t("order_success_title")}`,
        text: t("order_success_message"),
        confirmButtonText: t("view_history"),
        confirmButtonColor: "#f97316",
        allowOutsideClick: false,
      });

      navigate("/history");
    } finally {
      setLoading(false);
    }
  };

  if (!menu) {
    return (
      <div className="flex h-screen items-center justify-center">
        {t("no_menu")}
      </div>
    );
  }

  const expired = new Date() > new Date(menu.deadline);

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
      {loading && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="flex flex-col items-center rounded-2xl bg-white px-10 py-8 shadow-2xl">
            <div className="h-14 w-14 animate-spin rounded-full border-4 border-orange-500 border-t-transparent"></div>

            <h3 className="mt-6 text-xl font-bold">{t("submitting_order")}</h3>

            <p className="mt-2 text-gray-500">{t("please_wait")}</p>
          </div>
        </div>
      )}

      {expired && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-center sm:p-5">
          <h2 className="text-lg font-bold text-red-600 sm:text-xl">
            ⛔ {t("order_closed")}
          </h2>

          <p className="mt-2 text-gray-600">
            {t("deadline")}: {formatDateTime(menu.deadline)}
          </p>
        </div>
      )}

      {/* Tabs */}

      <div className="mb-10">
        <DayTabs
          days={menu.days}
          currentDay={currentDay}
          onChange={handleDayChange}
          completed={isDayCompleted}
        />
      </div>
      {isDayClosed && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center font-semibold text-red-700">
          🔒 {t("day_off_message")}
        </div>
      )}
      <div className="space-y-9">
        {mealStructure.map((periodConfig) => {
          const { id: period, options } = periodConfig;
          const periodLabel = i18n.language === "en" ? periodConfig.labelEn || periodConfig.label : periodConfig.label;
          const hasGroupedChoices = Boolean(periodConfig.choiceGroups?.length);
          const categoryViews = [
            { id: "rice", label: t("meal_rice"), icon: CookingPot, optionIds: options.filter((option) => option.choiceGroup || option.autoSelect).map(({ id }) => id) },
            { id: "vegetarian", label: t("meal_vegetarian"), icon: UtensilsCrossed, optionIds: options.filter((option) => option.id === "vegetarian").map(({ id }) => id) },
            { id: "noodles", label: t("meal_noodles"), icon: CupSoda, optionIds: options.filter((option) => option.id === "noodles").map(({ id }) => id) },
            { id: "soup", label: t("meal_soup"), icon: Soup, optionIds: options.filter((option) => option.id === "porridge").map(({ id }) => id) },
          ].filter((category) => category.optionIds.length > 0);
          const activeCategory = categoryViews.some(({ id }) => id === activeCategoryByPeriod[period])
            ? activeCategoryByPeriod[period]
            : categoryViews[0]?.id;
          const choiceGroups = periodConfig.choiceGroups || [];
          const expertLunchFlow = menu.guestType === "expert" && period === "lunch" && hasGroupedChoices;
          const expertMainGroup = expertLunchFlow ? choiceGroups.find((group) => options.some((option) => option.choiceGroup === group.id)) : null;
          const expertMenuOptions = expertMainGroup ? options.filter((option) => option.choiceGroup === expertMainGroup.id) : [];
          const expertLunchSelection = orders[currentDay]?.selections?.[period];
          const selectedExpertMenu = expertMainGroup && typeof expertLunchSelection === "object"
            ? expertLunchSelection?.[expertMainGroup.id]
            : null;
          const activeExpertMenu = expertLunchFlow
            ? expertMenuOptions.some((option) => option.id === activeChoiceGroupByPeriod[period]) || activeChoiceGroupByPeriod[period] === "__auto__"
              ? activeChoiceGroupByPeriod[period]
              : selectedExpertMenu || expertMenuOptions[0]?.id || "__auto__"
            : null;
          const automaticOptions = options.filter((option) => option.autoSelect);
          const hasAutomaticItems = automaticOptions.some(({ id }) =>
            (displayedMeals[period]?.[id] || []).some((food) => typeof food === "string" ? food.trim() : food?.name?.trim()),
          );
          const activeChoiceGroup = (activeChoiceGroupByPeriod[period] === "__auto__" && hasAutomaticItems)
            ? "__auto__"
            : choiceGroups.some(({ id }) => id === activeChoiceGroupByPeriod[period])
            ? activeChoiceGroupByPeriod[period]
            : choiceGroups[0]?.id;
          const availableCategories = options.filter(({ id: category }) =>
            (displayedMeals[period]?.[category] || []).some((dish) => typeof dish === "string" ? dish.trim() : dish?.name?.trim()),
          );
          const selectedOption = orders[currentDay]?.selections?.[period]
            || orders[currentDay]?.mains.find((item) => item.mealPeriod === period)?.category;
          const selectedCategory = availableCategories.some(({ id }) => id === selectedOption) ? selectedOption : null;
          const displayCategory = selectedCategory || availableCategories[0]?.id;
          const selectedFoods = displayCategory
            ? (displayedMeals[period]?.[displayCategory] || []).filter((dish) => typeof dish === "string" ? dish.trim() : dish?.name?.trim())
            : [];

          return (
            <section key={period} className="border-t border-orange-200/80 pt-5 first:border-t-0 first:pt-0">
              <div className="mb-4 flex items-center justify-between gap-3 text-slate-800">
                <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-white shadow-sm">
                  {period === "breakfast" ? <CupSoda size={18} /> : period === "lunch" ? <UtensilsCrossed size={18} /> : <CookingPot size={18} />}
                </span>
                <h2 className="text-lg font-bold sm:text-xl">{periodLabel}</h2>
                </div>
                {menu.guestType === "expert" && period === "breakfast" && editable && !isReadonly && !isDayClosed && (
                  <button
                    type="button"
                    aria-pressed={orders[currentDay]?.selections?.[period] === "__skip__"}
                    onClick={toggleBreakfastSkip}
                    className={`shrink-0 rounded-xl border px-4 py-2 text-sm font-semibold transition ${orders[currentDay]?.selections?.[period] === "__skip__" ? "border-orange-500 bg-orange-500 text-white" : "border-orange-200 bg-white text-orange-700 hover:bg-orange-50"}`}
                  >
                    {orders[currentDay]?.selections?.[period] === "__skip__" ? (i18n.language === "en" ? "Eat breakfast" : "Ăn sáng") : (i18n.language === "en" ? "Skip breakfast" : "Không ăn sáng")}
                  </button>
                )}
              </div>

              {hasGroupedChoices ? (
                <div className="grid gap-3 sm:grid-cols-[230px_minmax(0,1fr)] sm:items-stretch sm:gap-4">
                  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide sm:h-full sm:flex-col sm:gap-[36px] sm:overflow-visible sm:pb-0">
                    {categoryViews.map(({ id, label, icon: Icon }) => {
                      const active = activeCategory === id;
                      const expertCategorySelected = id === "rice"
                        ? Boolean(selectedExpertMenu)
                        : id === "vegetarian" && expertLunchSelection === "vegetarian";
                      const savedSelection = orders[currentDay]?.selections?.[period];
                      const categoryComplete = expertLunchFlow
                        ? expertCategorySelected
                        : id === "rice" && choiceGroups.length > 0
                          ? choiceGroups.every((group) => Boolean(savedSelection?.[group.id]))
                          : categoryViews.find((category) => category.id === id)?.optionIds.some((optionId) =>
                            (typeof savedSelection === "string" ? savedSelection === optionId : Object.values(savedSelection || {}).includes(optionId))
                            || orders[currentDay]?.mains.some((item) => item.mealPeriod === period && item.category === optionId),
                          );
                      return <button key={id} type="button" aria-pressed={active} onClick={() => {
                        setActiveCategoryByPeriod((value) => ({ ...value, [period]: id }));
                        if (expertLunchFlow && editable && !isReadonly && !isDayClosed && id === "rice" && expertLunchSelection === "vegetarian") {
                          const autoCategories = options.filter((option) => option.autoSelect).map((option) => option.id);
                          setOrders((current) => current.map((orderDay, index) => index !== currentDay ? orderDay : ({
                            ...orderDay,
                            mains: orderDay.mains.filter((item) => item.mealPeriod !== period || autoCategories.includes(item.category)),
                            selections: { ...(orderDay.selections || {}), [period]: {} },
                          })));
                        } else if (expertLunchFlow && editable && !isReadonly && !isDayClosed && id === "vegetarian" && expertLunchSelection !== "vegetarian") {
                          selectOption(period, "vegetarian");
                        } else if (!expertLunchFlow && id !== "rice") {
                          const optionId = categoryViews.find((category) => category.id === id)?.optionIds.find((candidate) => !options.find((option) => option.id === candidate)?.choiceGroup);
                          if (optionId && orders[currentDay]?.selections?.[period] !== optionId) selectOption(period, optionId);
                        }
                      }} className={`flex min-h-12 min-w-[150px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition sm:w-full sm:min-w-0 ${active ? "border-orange-500 bg-orange-500 text-white shadow-sm" : "border-orange-100 bg-white/90 text-slate-700 hover:border-orange-300 hover:bg-orange-50"}`}><Icon size={18} className={active ? "text-white" : "text-orange-600"}/><span className="min-w-0 flex-1">{label}</span><span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${categoryComplete ? "border-white bg-white text-orange-600" : active ? "border-white/80 text-transparent" : "border-slate-300 bg-white text-transparent"}`} aria-hidden="true">{categoryComplete && <Check size={14} strokeWidth={3}/>}</span></button>;
                    })}
                  </div>
                  <div className="flex min-h-[270px] items-center justify-center p-3 sm:items-stretch sm:p-0">
                    {expertLunchFlow && activeCategory === "rice" ? (
                      <div className="w-full space-y-4">
                        <div className="mx-auto flex w-full max-w-[550px] gap-3 overflow-x-auto pb-1 scrollbar-hide">
                          {expertMenuOptions.map((option) => {
                            const selected = selectedExpertMenu === option.id;
                            const active = activeExpertMenu === option.id;
                            const menuLabel = option.id === "main_1" ? "Thực đơn 1" : option.id === "main_2" ? "Thực đơn 2" : option.label;
                            const label = i18n.language === "en" ? (option.id === "main_1" ? "Menu 1" : option.id === "main_2" ? "Menu 2" : option.labelEn || menuLabel) : menuLabel;
                            return <button key={option.id} type="button" aria-pressed={selected} onClick={() => {
                              setActiveChoiceGroupByPeriod((current) => ({ ...current, [period]: option.id }));
                              if (editable && !isReadonly && !isDayClosed) selectOption(period, option.id, expertMainGroup.id);
                            }} className={`flex min-h-12 shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${active || selected ? "border-orange-500 bg-orange-500 text-white shadow-sm" : "border-orange-100 bg-white/90 text-slate-700 hover:border-orange-300 hover:bg-orange-50"}`}>
                              <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${selected ? "border-white bg-white text-orange-600" : active ? "border-white/80" : "border-slate-300 bg-white"}`}>{selected && <Check size={13} strokeWidth={3}/>}</span>{label}
                            </button>;
                          })}
                          {hasAutomaticItems && <button type="button" aria-pressed={activeExpertMenu === "__auto__"} onClick={() => setActiveChoiceGroupByPeriod((current) => ({ ...current, [period]: "__auto__" }))} className={`flex min-h-12 shrink-0 items-center justify-center rounded-xl border px-4 py-2 text-sm font-semibold transition ${activeExpertMenu === "__auto__" ? "border-orange-500 bg-orange-500 text-white shadow-sm" : "border-orange-100 bg-white/90 text-slate-700 hover:border-orange-300 hover:bg-orange-50"}`}>
                            {i18n.language === "en" ? "Sides & soup" : "Món phụ và canh"}
                          </button>}
                        </div>
                        {activeExpertMenu === "__auto__" ? (
                          <section className="mx-auto w-full max-w-[550px] rounded-2xl border border-orange-100 bg-white/75 p-3 shadow-sm sm:p-4">
                            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide sm:justify-center">
                              {automaticOptions.flatMap((option) => (displayedMeals[period]?.[option.id] || []).filter((food) => typeof food === "string" ? food.trim() : food?.name?.trim()).map((food, index) => {
                                const name = typeof food === "string" ? food : food.name || "";
                                const nameEn = typeof food === "string" ? "" : food.nameEn || "";
                                return <article key={food._id || `${option.id}-${index}`} className="w-[140px] shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-sm sm:w-[160px]">
                                  <div className="aspect-square w-full overflow-hidden rounded-lg bg-orange-50"><img src={typeof food === "string" ? "https://placehold.co/600" : food.image || "https://placehold.co/600"} alt={i18n.language === "en" ? nameEn || name : name} className="h-full w-full object-cover"/></div>
                                  <div className="px-0.5 pb-0.5 pt-2"><p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-800">{i18n.language === "en" ? nameEn || name : name}</p></div>
                                </article>;
                              }))}
                            </div>
                          </section>
                        ) : (
                          <section className="mx-auto w-full max-w-[550px] rounded-2xl border border-orange-100 bg-white/75 p-3 shadow-sm sm:p-4">
                            <div className="flex justify-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
                              {getExpertMenuFoods(displayedMeals[period]?.[activeExpertMenu], activeExpertMenu).filter((food) => typeof food === "string" ? food.trim() : food?.name?.trim()).map((food, index) => {
                                const name = typeof food === "string" ? food : food.name || "";
                                const nameEn = typeof food === "string" ? "" : food.nameEn || "";
                                const displayName = i18n.language === "en" ? nameEn || name : name;
                                return <article key={food._id || `${activeExpertMenu}-${index}`} className="w-[140px] shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:w-[160px]">
                                  <div className="aspect-square w-full p-2"><div className="h-full w-full overflow-hidden rounded-lg bg-orange-50"><img src={typeof food === "string" ? "https://placehold.co/600" : food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" className="h-full w-full object-cover"/></div></div>
                                  <div className="px-2.5 pb-2 pt-1"><p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-800">{displayName}</p></div>
                                </article>;
                              })}
                            </div>
                          </section>
                        )}
                      </div>
                    ) : activeCategory === "rice" ? (
                      <div className="w-full space-y-4">
                        <div className="mx-auto flex w-full max-w-[550px] gap-3 overflow-x-auto pb-1 scrollbar-hide">
                          {choiceGroups.map((group) => {
                            const active = activeChoiceGroup === group.id;
                            const completed = Boolean(orders[currentDay]?.selections?.[period]?.[group.id]);
                            const label = i18n.language === "en" ? group.labelEn || group.label : group.label;
                            return <button key={group.id} type="button" aria-pressed={active} onClick={() => setActiveChoiceGroupByPeriod((current) => ({ ...current, [period]: group.id }))} className={`flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${active ? "border-orange-500 bg-orange-500 text-white shadow-sm" : completed ? "border-orange-200 bg-orange-50 text-orange-700" : "border-orange-100 bg-white/90 text-slate-700 hover:border-orange-300 hover:bg-orange-50"}`}>
                              {completed && <Check size={16} strokeWidth={3} />}{label}
                            </button>;
                          })}
                          {hasAutomaticItems && <button type="button" aria-pressed={activeChoiceGroup === "__auto__"} onClick={() => setActiveChoiceGroupByPeriod((current) => ({ ...current, [period]: "__auto__" }))} className={`flex min-h-12 shrink-0 items-center justify-center rounded-xl border px-4 py-2 text-sm font-semibold transition ${activeChoiceGroup === "__auto__" ? "border-orange-500 bg-orange-500 text-white shadow-sm" : "border-orange-100 bg-white/90 text-slate-700 hover:border-orange-300 hover:bg-orange-50"}`}>
                            {i18n.language === "en" ? "Sides & soup" : "Món phụ và canh"}
                          </button>}
                        </div>
                        {activeChoiceGroup === "__auto__" ? (
                          <section className="mx-auto w-full max-w-[550px] rounded-2xl border border-orange-100 bg-white/75 p-3 shadow-sm sm:p-4">
                            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide sm:justify-center">
                              {automaticOptions.flatMap((option) => (displayedMeals[period]?.[option.id] || []).filter((food) => typeof food === "string" ? food.trim() : food?.name?.trim()).map((food, index) => {
                                const name = typeof food === "string" ? food : food.name || "";
                                const nameEn = typeof food === "string" ? "" : food.nameEn || "";
                                return <article key={food._id || `${option.id}-${index}`} className="w-[140px] shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-sm sm:w-[160px]">
                                  <div className="aspect-square w-full overflow-hidden rounded-lg bg-orange-50"><img src={typeof food === "string" ? "https://placehold.co/600" : food.image || "https://placehold.co/600"} alt={i18n.language === "en" ? nameEn || name : name} className="h-full w-full object-cover"/></div>
                                  <div className="px-0.5 pb-0.5 pt-2"><p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-800">{i18n.language === "en" ? nameEn || name : name}</p></div>
                                </article>;
                              }))}
                            </div>
                          </section>
                        ) : choiceGroups.filter((group) => group.id === activeChoiceGroup).map((group) => {
                          const groupOptions = options.filter((option) => option.choiceGroup === group.id).filter(({ id }) =>
                            (displayedMeals[period]?.[id] || []).some((dish) => typeof dish === "string" ? dish.trim() : dish?.name?.trim()),
                          );
                          const selectedId = orders[currentDay]?.selections?.[period]?.[group.id];
                          return <section key={group.id} className="relative mx-auto w-full max-w-[550px] rounded-2xl border border-orange-100 bg-white/75 p-3 shadow-sm sm:p-4">
                            <span className="absolute right-4 top-3 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700">{i18n.language === "en" ? "Choose 1" : "Chọn 1"}</span>
                            <div className="flex justify-center gap-3 overflow-x-auto pb-2 scrollbar-hide">
                            {groupOptions.map((option) => {
                              const foods = (displayedMeals[period]?.[option.id] || []).filter((dish) => typeof dish === "string" ? dish.trim() : dish?.name?.trim());
                              const selected = selectedId === option.id;
                              return <button key={option.id} type="button" aria-pressed={selected} disabled={isReadonly || !editable || isDayClosed} onClick={() => selectOption(period, option.id, group.id)} className={`w-[140px] shrink-0 overflow-hidden rounded-xl border bg-white text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:w-[160px] ${selected ? "border-orange-500 ring-2 ring-orange-200" : "border-slate-200 hover:border-orange-300"} disabled:cursor-default`}>
                                {foods.map((food, index) => { const name = typeof food === "string" ? food : food.name || ""; const nameEn = typeof food === "string" ? "" : food.nameEn || ""; const displayName = i18n.language === "en" ? nameEn || name : name; return <div key={food._id || `${name}-${index}`}><div className="relative aspect-square w-full p-2"><div className="relative h-full w-full overflow-hidden rounded-lg bg-orange-50"><img src={food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" className="h-full w-full object-cover"/>{selected && <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-orange-500 text-white shadow-md"><Check size={15} strokeWidth={3}/></span>}</div></div><div className="px-2.5 pb-2 pt-1"><p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-800">{displayName}</p></div></div>; })}
                              </button>;
                            })}
                            </div>
                          </section>;
                        })}
                      </div>
                    ) : (
                      <div className={`flex h-full w-full gap-3 ${activeCategory === "vegetarian" ? "flex-nowrap justify-start overflow-x-auto scrollbar-hide sm:justify-center" : "flex-wrap content-center justify-center"}`}>
                        {categoryViews.find(({ id }) => id === activeCategory)?.optionIds.flatMap((category) => (expertLunchFlow ? getExpertMenuFoods(displayedMeals[period]?.[category], category) : displayedMeals[period]?.[category] || []).map((food, index) => {
                          const name = typeof food === "string" ? food : food.name || "";
                          const nameEn = typeof food === "string" ? "" : food.nameEn || "";
                          const displayName = i18n.language === "en" ? nameEn || name : name;
                          if (activeCategory === "vegetarian") {
                            return <article key={food._id || `${category}-${index}`} className="flex w-[140px] shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:w-[160px]">
                              <div className="aspect-square w-full overflow-hidden rounded-xl bg-orange-50"><img src={typeof food === "string" ? "https://placehold.co/600" : food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" /></div>
                              <div className="flex min-h-16 flex-1 items-center justify-center px-1 py-2 text-center"><p className="line-clamp-2 text-sm font-semibold text-slate-800">{displayName}</p></div>
                            </article>;
                          }
                          const horizontalCard = activeCategory === "vegetarian" || activeCategory === "noodles" || activeCategory === "soup";
                          return horizontalCard ? (
                            <article key={food._id || `${category}-${index}`} className="grid h-full min-h-32 w-full max-w-[550px] grid-cols-[96px_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:min-h-0 sm:h-full sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-5 sm:p-4">
                              <div className="h-24 w-24 overflow-hidden rounded-xl bg-orange-50 sm:h-40 sm:w-40">
                                <img src={typeof food === "string" ? "https://placehold.co/600" : food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                              </div>
                              <div className="w-full min-w-0 px-1 py-2 text-center">
                                <h3 className="break-words text-base font-semibold leading-snug text-slate-800 sm:text-lg">{displayName}</h3>
                                {typeof food !== "string" && food.subtitle && <p className="mt-1 line-clamp-2 text-sm text-slate-500 sm:text-base">{food.subtitle}</p>}
                              </div>
                            </article>
                          ) : (
                            <article key={food._id || `${category}-${index}`} className="flex w-[170px] flex-col rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                              <div className="aspect-square w-full overflow-hidden rounded-xl bg-orange-50"><img src={typeof food === "string" ? "https://placehold.co/600" : food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" /></div>
                              <div className="flex min-h-16 flex-1 items-center justify-center px-1 py-2 text-center"><p className="line-clamp-2 text-sm font-semibold text-slate-800">{displayName}</p></div>
                            </article>
                          );
                        }))}
                        {!categoryViews.find(({ id }) => id === activeCategory)?.optionIds.some((category) => (displayedMeals[period]?.[category] || []).length > 0) && <p className="m-auto text-sm text-slate-500">{t("no_meal_period_menu")}</p>}
                      </div>
                    )}
                  </div>
                </div>
              ) : availableCategories.length ? (
                <div className="grid gap-3 sm:grid-cols-[230px_minmax(0,1fr)] sm:items-stretch sm:gap-4">
                  <div className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 scrollbar-hide sm:flex-col sm:gap-[30px] sm:overflow-visible sm:pb-0">
                    {options.map(({ id: category, label, labelEn, autoSelect }) => {
                      const Icon = CATEGORY_ICONS[category] || CookingPot;
                      const categoryAvailable = availableCategories.some((item) => item.id === category);
                      const selected = selectedCategory === category;
                      const viewing = displayCategory === category;
                      return (
                        <button
                          key={category}
                          type="button"
                          aria-pressed={selected}
                          disabled={isReadonly || !editable || isDayClosed || !categoryAvailable || autoSelect || periodConfig.autoSelect}
                          onClick={() => selectOption(period, category)}
                          className={`flex min-h-12 min-w-[160px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[11px] font-semibold transition sm:min-h-12 sm:w-full sm:min-w-0 sm:shrink sm:text-xs ${!categoryAvailable ? "cursor-not-allowed border-slate-100 bg-slate-50/80 text-slate-300" : selected ? "border-orange-500 bg-orange-500 text-white shadow-sm" : viewing ? "border-orange-300 bg-orange-50 text-slate-800" : "border-orange-100 bg-white/85 text-slate-700 hover:border-orange-300 hover:bg-orange-50"}`}
                        >
                          <Icon size={18} className={`shrink-0 ${!categoryAvailable ? "text-slate-300" : selected ? "text-white" : "text-orange-600"}`} />
                          <span className="min-w-0 flex-1 whitespace-nowrap">{i18n.language === "en" ? labelEn || label || t(`meal_${category}`) : label || t(`meal_${category}`)}</span>
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? "border-white bg-white text-orange-600" : categoryAvailable ? "border-slate-300 bg-white text-white" : "border-slate-200 bg-slate-50 text-white"}`} aria-hidden="true">
                            {selected && <Check size={14} strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {displayCategory ? (
                    selectedFoods.length === 1 ? (
                      <div className="flex justify-center sm:justify-center">
                        {selectedFoods.map((food, index) => {
                          const name = typeof food === "string" ? food : food.name || "";
                          const nameEn = typeof food === "string" ? "" : food.nameEn || "";
                          const subtitle = typeof food === "string" ? "" : food.subtitle || "";
                          const displayName = i18n.language === "en" ? nameEn || name : name;
          return (
                            <article key={food._id || `${name}-${index}`} className={`grid min-h-32 w-full grid-cols-[96px_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:gap-5 sm:p-4 ${period === "breakfast" ? "max-w-[550px] sm:min-h-[270px] sm:grid-cols-[160px_minmax(0,1fr)]" : "max-w-[440px] sm:h-[200px] sm:min-h-0 sm:grid-cols-[128px_minmax(0,1fr)]"}`}>
                              <div className={`overflow-hidden rounded-xl bg-orange-50 ${period === "breakfast" ? "h-24 w-24 sm:h-40 sm:w-40" : "h-24 w-24 sm:h-32 sm:w-32"}`}>
                                <img src={food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                              </div>
                              <div className="w-full min-w-0 px-1 py-2 text-center">
                                <h3 className="break-words text-base font-semibold leading-snug text-slate-800 sm:text-lg">{displayName}</h3>
                                {subtitle && <p className="mt-1 line-clamp-2 text-sm text-slate-500 sm:text-base">{subtitle}</p>}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex w-full items-start justify-start gap-2.5 overflow-x-auto overscroll-x-contain pb-2 scrollbar-hide sm:h-full sm:gap-3">
                        {selectedFoods.map((food, index) => {
                          const name = typeof food === "string" ? food : food.name || "";
                          const nameEn = typeof food === "string" ? "" : food.nameEn || "";
                          const subtitle = typeof food === "string" ? "" : food.subtitle || "";
                          const displayName = i18n.language === "en" ? nameEn || name : name;
                          return (
                            <article key={food._id || `${name}-${index}`} className="flex min-h-[220px] w-[150px] shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:h-full sm:min-h-0 sm:p-2">
                              <div className="aspect-square w-full shrink-0 overflow-hidden rounded-xl bg-orange-50">
                                <img src={food.image || "https://placehold.co/600"} alt={displayName} loading="lazy" decoding="async" className="h-full w-full rounded-xl object-cover" />
                              </div>
                              <div className="flex min-h-[60px] flex-1 flex-col items-center justify-center px-1 py-2 text-center">
                                <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-800 sm:text-sm">{displayName}</h3>
                                {subtitle && <p className="mt-1 line-clamp-1 text-[10px] text-slate-500 sm:text-xs">{subtitle}</p>}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )
                  ) : null}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/60 p-5 text-center text-sm text-slate-500">{t("no_meal_period_menu")}</div>
              )}
            </section>
          );
        })}
      </div>
      {!isReadonly && (
        <div className="mt-14 flex justify-center">
        <button
            onClick={handleSubmit}
            disabled={expired}
            className={`
                rounded-2xl
                px-14
                py-4
                text-lg
                font-bold
                text-white
                shadow-lg
                transition-all
                duration-300
                ${
                  expired
                    ? "cursor-not-allowed bg-gray-400"
                    : "bg-orange-500 hover:bg-orange-600 hover:shadow-xl active:scale-95"
                }
            `}
          >
            {expired ? t("expired") : t(submitText)}
          </button>
        </div>
      )}
    </div>
  );
}

export default WeekMenuContent;
