function normalizeMealStructure(menu, fallback = []) {
  const stored = Array.isArray(menu?.mealStructure) && menu.mealStructure.length
    ? menu.mealStructure
    : fallback;
  if (menu?.guestType !== "expert") return stored;

  const days = menu.days || [];
  const lunchKeys = days.flatMap((day) => Object.keys(day.meals?.lunch || {}));
  const lunch = stored.find((period) => period.id === "lunch");
  const sourceOptions = lunch?.options || [];
  const hasMenuOne = sourceOptions.some((option) => option.id === "main_1") || lunchKeys.includes("main_1");
  const hasMenuTwo = sourceOptions.some((option) => option.id === "main_2") || lunchKeys.includes("main_2");
  if (!hasMenuOne && !hasMenuTwo) return stored;

  const optionsById = new Map(sourceOptions.map((option) => [option.id, option]));
  const detectedIds = new Set([...sourceOptions.map((option) => option.id), ...lunchKeys]);
  const optionOrder = ["main_1", "main_2", "stir_fry", "soup", "vegetarian"];
  const options = optionOrder.filter((id) => detectedIds.has(id) || ["main_1", "main_2"].includes(id))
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
    options,
  };

  return stored.some((period) => period.id === "lunch")
    ? stored.map((period) => period.id === "lunch" ? normalizedLunch : period)
    : [...stored, normalizedLunch];
}

module.exports = normalizeMealStructure;
