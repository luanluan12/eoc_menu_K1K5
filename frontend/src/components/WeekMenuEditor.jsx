import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";

import DayMenuEditor from "./DayMenuEditor";
import { EMPLOYEE_STRUCTURE, EXPERT_STRUCTURE, importMenuExcel } from "../utils/menuExcelImporter";

const getStructureForType = (guestType, mealStructure) =>
  mealStructure || (guestType === "expert" ? EXPERT_STRUCTURE : EMPLOYEE_STRUCTURE);

const normalizeDishFileName = (value) => String(value || "")
  .replace(/\.[^.]+$/, "")
  .replace(/^\d+[\s._-]+/, "")
  .replace(/đ/gi, "d")
  .normalize("NFD")
  .replace(/\p{Diacritic}/gu, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

const readFilePreview = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error(`Không đọc được ảnh ${file.name}.`));
  reader.readAsDataURL(file);
});

const splitCombinedExpertLunchDishes = (meals, guestType) => {
  if (guestType !== "expert" || !meals) return meals || {};
  return Object.fromEntries(Object.entries(meals).map(([period, categories]) => {
    if (period !== "lunch") return [period, categories || {}];
    const nextCategories = { ...(categories || {}) };
    ["main_1", "main_2", "vegetarian"].forEach((category) => {
      const dishes = categories?.[category];
      if (!Array.isArray(dishes)) return;
      nextCategories[category] = dishes.flatMap((dish) => {
        const name = typeof dish === "string" ? dish : dish?.name || "";
        const names = name.split(/\s+\+\s+/).map((part) => part.trim()).filter(Boolean);
        if (names.length < 2) return [dish];
        const namesEn = (typeof dish === "string" ? "" : dish?.nameEn || "").split(/\s+\+\s+/);
        return names.map((part, index) => ({
          ...(typeof dish === "string" ? {} : dish),
          ...(index > 0 ? { _id: undefined, imagePublicId: "" } : {}),
          name: part,
          nameEn: namesEn[index]?.trim() || "",
        }));
      });
    });
    return [period, nextCategories];
  }));
};

const hasMenuContent = (draft) => {
  if (!draft?.days?.length) return false;
  const structure = getStructureForType(draft.guestType, draft.mealStructure);
  return draft.days.some((day) => structure.some(({ id: period, options = [] }) =>
    options.some(({ id: category }) => (day.meals?.[period]?.[category] || []).some((dish) =>
      typeof dish === "string" ? dish.trim() : dish?.name?.trim() || dish?.image,
    )),
  ));
};

const getDraftValidationError = (draft) => {
  const structure = getStructureForType(draft.guestType, draft.mealStructure);
  for (const [dayIndex, day] of draft.days.entries()) {
    const itemsFor = (period) => (structure.find((item) => item.id === period)?.options || []).flatMap(({ id: category }) =>
      (day.meals?.[period]?.[category] || []).map((dish) => typeof dish === "string" ? { name: dish, image: "" } : dish),
    );
    for (const periodConfig of structure) {
      const period = periodConfig.id;
      const periodItems = itemsFor(period).filter((dish) => dish.name?.trim() || dish.image);
      for (const group of periodConfig.choiceGroups || []) {
        if (group.required && (periodConfig.required || periodItems.length > 0)) {
          const availableOptionCount = periodConfig.options
            .filter((option) => option.choiceGroup === group.id)
            .filter((option) => (day.meals?.[period]?.[option.id] || []).some((dish) => (typeof dish === "string" ? dish : dish?.name)?.trim())).length;
          if (availableOptionCount < 2) return `Ngày ${dayIndex + 1} (${day.name}): ${group.label} cần đủ 2 lựa chọn có món.`;
        }
      }
      if (periodConfig.required && periodItems.length === 0) {
        return `Ngày ${dayIndex + 1} (${day.name}): ${periodConfig.label} cần ít nhất một món.`;
      }
      if (itemsFor(period).some((dish) => (dish.name?.trim() || dish.image) && !dish.name?.trim())) {
        return `Ngày ${dayIndex + 1} (${day.name}): Mỗi món trong ${periodConfig.label} cần có tên.`;
      }
    }
  }
  return null;
};

const buildMenuFormData = ({ week, guestType, days, openTime, deadline, mealStructure }) => {
  const structure = getStructureForType(guestType, mealStructure);
  const formData = new FormData();
  formData.append("week", week);
  formData.append("guestType", guestType);
  formData.append("mealStructure", JSON.stringify(structure));
  formData.append("year", Number(week.split("-W")[0]));
  formData.append("openTime", openTime);
  formData.append("deadline", deadline);

  const jsonDays = days.map((day) => ({
    date: day.date,
    mains: (day.mains || []).map((dish) => ({
      name: dish.name,
      nameEn: dish.nameEn || "",
      subtitle: dish.subtitle || "",
      subtitleEn: dish.subtitleEn || "",
      vegetarian: dish.vegetarian || false,
      type: dish.type || "normal",
      image: dish.image instanceof File ? "" : dish.image || "",
      imagePublicId: dish.imagePublicId || "",
    })),
    drinks: day.drink?.name ? [{
      name: day.drink.name,
      nameEn: day.drink.nameEn || "",
      subtitle: day.drink.subtitle || "",
      subtitleEn: day.drink.subtitleEn || "",
      type: "drink",
      image: day.drink.image instanceof File ? "" : day.drink.image || "",
      imagePublicId: day.drink.imagePublicId || "",
    }] : [],
    soups: day.soup?.name ? [{
      name: day.soup.name,
      nameEn: day.soup.nameEn || "",
      subtitle: day.soup.subtitle || "",
      subtitleEn: day.soup.subtitleEn || "",
      type: "soup",
      image: day.soup.image instanceof File ? "" : day.soup.image || "",
      imagePublicId: day.soup.imagePublicId || "",
    }] : [],
    desserts: [],
    meals: Object.fromEntries(structure.map(({ id: period, options }) => [period, Object.fromEntries(options.map(({ id: category }) => [
      category,
      (day.meals?.[period]?.[category] || []).map((dish) => ({
        _id: dish._id,
        name: typeof dish === "string" ? dish : dish.name || "",
        nameEn: dish.nameEn || "",
        subtitle: dish.subtitle || "",
        subtitleEn: dish.subtitleEn || "",
        image: dish.image instanceof File ? "" : dish.image || "",
        imagePublicId: dish.imagePublicId || "",
      })),
    ]))])),
  }));
  formData.append("days", JSON.stringify(jsonDays));

  days.forEach((day, dayIndex) => {
    (day.mains || []).forEach((dish, dishIndex) => {
      if (dish.image instanceof File) formData.append(`main_${dayIndex}_${dishIndex}_image`, dish.image);
    });
    if (day.drink?.image instanceof File) formData.append(`drink_${dayIndex}_0_image`, day.drink.image);
    if (day.soup?.image instanceof File) formData.append(`soup_${dayIndex}_0_image`, day.soup.image);
    structure.forEach(({ id: period, options }) => options.forEach(({ id: category }) => {
      (day.meals?.[period]?.[category] || []).forEach((dish, dishIndex) => {
        if (dish.image instanceof File) formData.append(`meal_${dayIndex}_${period}_${category}_${dishIndex}_image`, dish.image);
      });
    }));
  });
  return formData;
};

function WeekMenuEditor({
  initialData = null,

  onSave,

  loading = false,
  historyMenus = [],
  historyLoading = false,
}) {
  const [week, setWeek] = useState("");
  const [guestType, setGuestType] = useState("employee");
  const [menuDrafts, setMenuDrafts] = useState({});

  const [days, setDays] = useState([]);

  const [currentDay, setCurrentDay] = useState(0);

  const [openTime, setOpenTime] = useState("");

  const [deadline, setDeadline] = useState("");

  const [allowedWeek, setAllowedWeek] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [importedWeek, setImportedWeek] = useState("");
  const [mealStructure, setMealStructure] = useState(null);
  const [excelImporting, setExcelImporting] = useState(false);
  const [imagesImporting, setImagesImporting] = useState(false);
  const excelInputRef = useRef(null);
  const imagesInputRef = useRef(null);
  const resolvedMealStructure = mealStructure || (guestType === "expert" ? EXPERT_STRUCTURE : EMPLOYEE_STRUCTURE);
  useEffect(() => {
    if (!initialData) return;

    setWeek(initialData.week);
    setGuestType(initialData.guestType === "expert" ? "expert" : "employee");
    setMealStructure(initialData.mealStructure || null);

    setOpenTime(initialData.openTime ? initialData.openTime.slice(0, 16) : "");

    setDeadline(initialData.deadline ? initialData.deadline.slice(0, 16) : "");

    const loadedDays = initialData.days.map((day) => ({
      ...day,

      date: new Date(day.date),

      drink: day.drinks?.[0] || {
        name: "",
        image: null,
      },

      soup: day.soups?.[0] || {
        name: "",
        image: null,
      },

      mains: day.mains || [],
      meals: splitCombinedExpertLunchDishes(day.meals || {
        lunch: {
          rice: day.mains || [], vegetarian: [], noodles: day.drinks || [], soup: day.soups || [],
        },
        dinner: { rice: [], vegetarian: [], noodles: [], soup: [] },
      }, initialData.guestType),
    }));

    if (loadedDays.length === 5) {
      const saturday = new Date(loadedDays[4].date);
      saturday.setDate(saturday.getDate() + 1);
      loadedDays.push({
        date: saturday,
        mains: [],
        meals: { lunch: { rice: [], vegetarian: [], noodles: [], soup: [] }, dinner: { rice: [], vegetarian: [], noodles: [], soup: [] } },
        drink: { name: "", image: null },
        soup: { name: "", image: null },
        orderingClosed: false,
      });
    }

    setDays(loadedDays);

    setCurrentDay(0);
  }, [initialData]);

  useEffect(() => {
    if (initialData) return;

    const now = new Date();

    // Chế độ test: tạo menu cho tuần hiện tại.
    // Khôi phục dòng dưới khi kết thúc test để tạo menu tuần sau.
    // now.setDate(now.getDate() + 7);

    const getISOWeek = (date) => {
      const d = new Date(
        Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
      );

      d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));

      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));

      const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);

      return {
        year: d.getUTCFullYear(),

        week,
      };
    };

    const { year, week } = getISOWeek(now);

    const value = `${year}-W${String(week).padStart(2, "0")}`;
    setAllowedWeek(value);
    setWeek(value);
  }, [initialData]);
  // useEffect(() => {

  //     const now = new Date();

  //     // Demo: tạo menu tuần hiện tại
  //     // now.setDate(now.getDate() + 7);

  //     const getISOWeek = (date) => {

  //         const d = new Date(Date.UTC(
  //             date.getFullYear(),
  //             date.getMonth(),
  //             date.getDate()
  //         ));

  //         d.setUTCDate(
  //             d.getUTCDate() + 4 - (d.getUTCDay() || 7)
  //         );

  //         const yearStart = new Date(Date.UTC(
  //             d.getUTCFullYear(),
  //             0,
  //             1
  //         ));

  //         const week = Math.ceil(
  //             (((d - yearStart) / 86400000) + 1) / 7
  //         );

  //         return {
  //             year: d.getUTCFullYear(),
  //             week
  //         };

  //     };

  //     const { year, week } = getISOWeek(now);

  //     const value =
  //         `${year}-W${String(week).padStart(2, "0")}`;

  //     setAllowedWeek(value);

  //     setWeek(value);

  // }, []);
  useEffect(() => {
    if (initialData) return;

    if (!week) {
      setDays([]);

      return;
    }

    generateDays(week);
  }, [week, initialData]);

  const generateDays = (weekString) => {
    const [year, weekNumber] = weekString.split("-W");

    const monday = getMonday(
      Number(year),

      Number(weekNumber),
    );

    const names = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

    const list = [];

    for (let i = 0; i < 6; i++) {
      const date = new Date(monday);

      date.setDate(monday.getDate() + i);

      list.push({
        name: names[i],

        date,

        mains: [],
        meals: { lunch: { rice: [], vegetarian: [], noodles: [], soup: [] }, dinner: { rice: [], vegetarian: [], noodles: [], soup: [] } },

        drink: {
          name: "",

          image: null,
        },

        soup: {
          name: "",

          image: null,
        },
      });
    }

    setDays(list);

    setCurrentDay(0);

    // ========================
    // Open Time
    // Thứ 4 tuần trước 09:00
    // ========================

    const openDate = new Date(monday);

    openDate.setDate(monday.getDate() - 5);

    // // Open Time: Thứ 4 tuần này
    // openDate.setDate(monday.getDate() + 2);

    openDate.setHours(9, 0, 0, 0);

    // ========================
    // Deadline
    // Chế độ test: cho đặt đến thứ 6 của tuần hiện tại lúc 16:00.
    // ========================

    const deadlineDate = new Date(monday);

    // Deadline production: Thứ 6 tuần trước.
    // deadlineDate.setDate(monday.getDate() - 3);
    // Deadline test: Thứ 6 tuần hiện tại.
    deadlineDate.setDate(monday.getDate() + 4);

    deadlineDate.setHours(16, 0, 0, 0);

    const formatDateTime = (date) => {
      const pad = (n) => String(n).padStart(2, "0");

      return (
        `${date.getFullYear()}-` +
        `${pad(date.getMonth() + 1)}-` +
        `${pad(date.getDate())}T` +
        `${pad(date.getHours())}:` +
        `${pad(date.getMinutes())}`
      );
    };

    setOpenTime(formatDateTime(openDate));

    setDeadline(formatDateTime(deadlineDate));
  };

  const getMonday = (year, week) => {
    const simple = new Date(Date.UTC(year, 0, 4));

    const day = simple.getUTCDay() || 7;

    simple.setUTCDate(simple.getUTCDate() - day + 1);

    simple.setUTCDate(simple.getUTCDate() + (week - 1) * 7);

    return new Date(simple);
  };

  // ===============================
  // Update day
  // ===============================

  const updateDay = (newDay) => {
    const clone = [...days];

    clone[currentDay] = newDay;

    setDays(clone);
  };

  const changeGuestType = (nextGuestType) => {
    if (nextGuestType === guestType) return;
    setMenuDrafts((current) => ({
      ...current,
      [guestType]: { guestType, days, mealStructure, importedWeek },
    }));

    const nextDraft = menuDrafts[nextGuestType];
    if (nextDraft) {
      setDays(nextDraft.days);
      setMealStructure(nextDraft.mealStructure || null);
      setImportedWeek(nextDraft.importedWeek || "");
    } else {
      setDays(days.map((day) => ({
        ...day,
        mains: [],
        meals: {},
        drink: { name: "", image: null },
        soup: { name: "", image: null },
      })));
      setMealStructure(null);
      setImportedWeek("");
    }
    setCurrentDay(0);
    setGuestType(nextGuestType);
  };

  const handleExcelImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      setExcelImporting(true);
      const imported = await importMenuExcel(file, guestType);
      setDays((currentDays) => currentDays.map((day, index) => ({
        ...day,
        meals: imported.mealsByDay[index] || {},
      })));
      setMealStructure(imported.mealStructure);
      setCurrentDay(0);
      setImportedWeek("");
    } catch (error) {
      alert(error.message || "Không thể đọc file Excel menu.");
    } finally {
      setExcelImporting(false);
    }
  };

  const handleImagesImport = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    const targets = [];
    days.forEach((day, dayIndex) => {
      resolvedMealStructure.forEach(({ id: period, options = [] }) => options.forEach(({ id: category }) => {
        (day.meals?.[period]?.[category] || []).forEach((dish, dishIndex) => targets.push({
          dayIndex, bucket: "meal", period, category, dishIndex,
          name: typeof dish === "string" ? dish : dish?.name,
        }));
      }));
      (day.mains || []).forEach((dish, dishIndex) => targets.push({ dayIndex, bucket: "mains", dishIndex, name: dish?.name }));
      if (day.drink?.name) targets.push({ dayIndex, bucket: "drink", name: day.drink.name });
      if (day.soup?.name) targets.push({ dayIndex, bucket: "soup", name: day.soup.name });
    });

    setImagesImporting(true);
    try {
      const assignments = [];
      const unmatched = [];
      const seenFileNames = new Set();
      for (const file of files) {
        const normalizedFileName = normalizeDishFileName(file.name);
        if (!normalizedFileName) {
          unmatched.push(file.name);
          continue;
        }
        if (seenFileNames.has(normalizedFileName)) {
          unmatched.push(`${file.name} (trùng tên ảnh)`);
          continue;
        }
        seenFileNames.add(normalizedFileName);
        const matches = targets.filter((target) => normalizeDishFileName(target.name) === normalizedFileName);
        if (!matches.length) {
          unmatched.push(file.name);
          continue;
        }
        const preview = await readFilePreview(file);
        matches.forEach((target) => assignments.push({ ...target, file, preview }));
      }

      if (assignments.length) {
        setDays((currentDays) => currentDays.map((day, dayIndex) => {
          const dayAssignments = assignments.filter((item) => item.dayIndex === dayIndex);
          if (!dayAssignments.length) return day;
          let nextDay = { ...day };
          dayAssignments.forEach((item) => {
            const setDishImage = (dish) => ({
              ...(typeof dish === "string" ? { name: dish } : dish),
              image: item.file,
              preview: item.preview,
            });
            if (item.bucket === "meal") {
              const meals = { ...(nextDay.meals || {}), [item.period]: { ...(nextDay.meals?.[item.period] || {}) } };
              const list = [...(meals[item.period][item.category] || [])];
              list[item.dishIndex] = setDishImage(list[item.dishIndex]);
              meals[item.period][item.category] = list;
              nextDay.meals = meals;
            } else if (item.bucket === "mains") {
              const mains = [...(nextDay.mains || [])];
              mains[item.dishIndex] = setDishImage(mains[item.dishIndex]);
              nextDay.mains = mains;
            } else {
              nextDay[item.bucket] = setDishImage(nextDay[item.bucket]);
            }
          });
          return nextDay;
        }));
      }

      const matchedFiles = new Set(assignments.map((item) => item.file.name)).size;
      const summary = [`Đã ghép ${matchedFiles} ảnh vào ${assignments.length} món.`];
      if (unmatched.length) summary.push(`Không tìm thấy món khớp với: ${unmatched.join(", ")}`);
      alert(summary.join("\n"));
    } catch (error) {
      alert(error.message || "Không thể ghép ảnh theo tên món.");
    } finally {
      setImagesImporting(false);
    }
  };

  const importMenu = (menu) => {
    setDays((currentDays) =>
      currentDays.map((day, index) => {
        const sourceDay = menu.days?.[index] || {};
        const cloneDish = (dish) => ({
          name: dish?.name || "",
          nameEn: dish?.nameEn || "",
          subtitle: dish?.subtitle || "",
          subtitleEn: dish?.subtitleEn || "",
          vegetarian: dish?.vegetarian || false,
          type: dish?.type || "normal",
          image: dish?.image || null,
          imagePublicId: dish?.imagePublicId || "",
        });

        return {
          ...day,
          meals: splitCombinedExpertLunchDishes(sourceDay.meals || {
            lunch: { rice: sourceDay.mains || [], vegetarian: [], noodles: sourceDay.drinks || [], soup: sourceDay.soups || [] },
            dinner: { rice: [], vegetarian: [], noodles: [], soup: [] },
          }, guestType),
          mains: (sourceDay.mains || []).map(cloneDish),
          drink: sourceDay.drinks?.[0]
            ? cloneDish(sourceDay.drinks[0])
            : { name: "", image: null },
          soup: sourceDay.soups?.[0]
            ? cloneDish(sourceDay.soups[0])
            : { name: "", image: null },
        };
      }),
    );
    setCurrentDay(0);
    setMealStructure(menu.mealStructure || null);
    setImportedWeek(menu.week);
    setHistoryOpen(false);
  };

  // ===============================
  // Submit
  // ===============================

  const submit = () => {
    if (loading) return;
    if (!week) {
      alert("Vui lòng chọn tuần");
      return;
    }

    const draftsByType = {
      ...menuDrafts,
      [guestType]: { guestType, days, mealStructure },
    };
    const draftsToSave = ["employee", "expert"]
      .map((type) => draftsByType[type])
      .filter(hasMenuContent);

    if (!draftsToSave.length) {
      alert("Vui lòng import hoặc nhập ít nhất một thực đơn.");
      return;
    }

    for (const draft of draftsToSave) {
      const error = getDraftValidationError(draft);
      if (error) {
        const label = draft.guestType === "expert" ? "Menu Chuyên gia" : "Menu Nhân viên";
        alert(label + ": " + error);
        return;
      }
    }

    const payloads = draftsToSave.map((draft) => buildMenuFormData({
      ...draft,
      week,
      openTime,
      deadline,
    }));
    onSave(payloads.length === 1 ? payloads[0] : payloads);
  };

  return (
    <>
    <div className="space-y-8" inert={loading} aria-busy={loading}>
      {/* Header */}

      <div className="rounded-2xl bg-white p-4 shadow sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <select
            value={guestType}
            disabled={!!initialData}
            onChange={(event) => changeGuestType(event.target.value)}
            aria-label="Loại user của menu"
            className="w-full rounded-xl border p-3 sm:w-56"
          >
            <option value="employee">Menu cho Nhân viên</option>
            <option value="expert">Menu cho Chuyên gia</option>
          </select>
          {!initialData && (
            <>
              <input ref={excelInputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleExcelImport} />
              <button type="button" onClick={() => excelInputRef.current?.click()} disabled={excelImporting} className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60 sm:w-auto">
                <FileSpreadsheet size={18} />{excelImporting ? "Đang đọc Excel..." : "Import Excel"}
              </button>
            </>
          )}
          <input ref={imagesInputRef} type="file" accept="image/*" multiple webkitdirectory="" directory="" className="hidden" onChange={handleImagesImport} />
          <button type="button" onClick={() => imagesInputRef.current?.click()} disabled={imagesImporting || loading || !days.length} className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 font-semibold text-orange-800 transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
            {imagesImporting ? "Đang ghép ảnh..." : "Tải ảnh"}
          </button>
          <input
            type="week"
            value={week}
            min={allowedWeek}
            max={allowedWeek}
            disabled={!!initialData}
            onChange={(event) => {
              if (event.target.value !== week) {
                setMenuDrafts({});
                setImportedWeek("");
              }
              setWeek(event.target.value);
            }}
            className="w-full rounded-xl border p-3 sm:w-auto"
          />

          {!initialData && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setHistoryOpen((open) => !open)}
                disabled={historyLoading || historyMenus.length === 0}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 font-semibold text-orange-700 transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <span>{historyLoading ? "Đang tải menu cũ..." : "Menu của các tuần trước"}</span>
                <span aria-hidden="true">⌄</span>
              </button>

              {historyOpen && (
                <div className="absolute right-0 z-20 mt-2 max-h-72 w-full min-w-72 overflow-y-auto rounded-xl border bg-white p-2 shadow-xl sm:w-80">
                  {historyMenus
                    .filter((menu) => menu.guestType === guestType && (!week || menu.week < week))
                    .map((menu) => (
                    <button
                      key={menu._id}
                      type="button"
                      onClick={() => importMenu(menu)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-left hover:bg-orange-50"
                    >
                      <span className="font-semibold">Tuần {menu.week}</span>
                      <span className="text-sm text-gray-500">
                        {menu.status === "published" ? "Đã gửi" : "Bản nháp"}
                      </span>
                    </button>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
        <p className="mt-3 text-sm text-slate-500">
          {initialData ? "Có thể chọn nhiều ảnh cùng lúc; tên file khớp với tên món (không phân biệt dấu hoặc chữ hoa/thường) để ghép tự động." : "Import Excel để nạp món; sau đó có thể chọn nhiều ảnh cùng lúc, tên file khớp với tên món (không phân biệt dấu hoặc chữ hoa/thường) để ghép tự động."}
        </p>

        {importedWeek && (
          <p className="mt-3 text-sm text-orange-700">
            Đã lấy món từ tuần {importedWeek}. Ngày và thời gian gửi vẫn thuộc tuần {week}.
          </p>
        )}
      </div>

      <div className="mt-5">
        <div className="mt-5 grid grid-cols-2 gap-6"></div>
      </div>

      {week && (
        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          {/* LEFT */}

          <div className="overflow-x-auto rounded-2xl bg-white p-3 shadow">
            <div className="flex gap-3 lg:block">
              {days.map(
                (
                  day,

                  index,
                ) => (
                  <button
                    key={index}
                    onClick={() => setCurrentDay(index)}
                    className={`min-w-[150px] lg:mb-3 lg:w-full rounded-xl p-4 transition

                                            ${
                                              currentDay === index
                                                ? "bg-orange-600 text-white"
                                                : "bg-gray-100"
                                            }`}
                  >
                    <div className="font-semibold">{day.name}</div>

                    <div className="text-sm">
                      {day.date.toLocaleDateString("vi-VN")}
                    </div>
                  </button>
                ),
              )}
            </div>
          </div>

          {/* RIGHT */}

          <div className="rounded-2xl bg-white p-4 shadow sm:p-6 lg:p-8">
            <DayMenuEditor day={days[currentDay]} onChange={updateDay} mealStructure={resolvedMealStructure} />
          </div>
        </div>
      )}

      {/* Submit */}

      {week && (
        <div className="flex justify-center lg:justify-end">
          <button
            onClick={submit}
            disabled={loading}
            className={`w-full rounded-xl px-8 py-4 font-semibold text-white transition lg:w-auto
        ${
          loading
            ? "cursor-not-allowed bg-gray-400"
            : "bg-orange-600 hover:bg-orange-700"
        }`}
          >
            {loading ? "Đang lưu menu..." : `💾 Lưu ${hasMenuContent({ guestType, days, mealStructure }) && hasMenuContent(menuDrafts[guestType === "employee" ? "expert" : "employee"]) ? "2 Menu Tuần" : "Menu Tuần"}`}
          </button>
        </div>
      )}
    </div>
    {loading && (
      <div className="fixed inset-0 z-[1000] flex cursor-wait items-center justify-center bg-slate-950/35 px-4" role="status" aria-live="polite">
        <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-5 text-slate-800 shadow-2xl">
          <span className="h-6 w-6 animate-spin rounded-full border-4 border-orange-200 border-t-orange-600" aria-hidden="true" />
          <span className="font-semibold">Đang lưu menu, vui lòng chờ...</span>
        </div>
      </div>
    )}
    </>
  );
}

export default WeekMenuEditor;
