import * as XLSX from "xlsx";

const GROUP_LABELS_EN = {
  rice_1: "Rice dish · Option 1",
  rice_2: "Rice dish · Option 2",
  side_dish: "Side dish",
  stir_fry_1: "Stir-fried dish · Option 1",
  stir_fry_2: "Stir-fried dish · Option 2",
  soup: "Soup",
  noodles: "Noodles",
  porridge: "Soup",
  vegetarian: "Vegetarian dish",
  savory_stir_fry: "Savory stir-fry",
  breakfast: "Breakfast menu",
  main_1: "Menu 1",
  main_2: "Menu 2",
  stir_fry: "Stir-fried dish",
};

export const EMPLOYEE_STRUCTURE = [
  {
    id: "lunch",
    label: "Buổi trưa",
    labelEn: "Lunch",
    required: true,
    choiceGroups: [
      { id: "main", label: "Món chính", labelEn: "Main dish", required: true },
      { id: "stir_fry", label: "Món xào", labelEn: "Stir-fried dish", required: true },
    ],
    options: [
      ["rice_1", "Món chính · Lựa chọn 1", "main"],
      ["rice_2", "Món chính · Lựa chọn 2", "main"],
      ["stir_fry_1", "Món xào · Lựa chọn 1", "stir_fry"],
      ["stir_fry_2", "Món xào · Lựa chọn 2", "stir_fry"],
      ["side_dish", "Món phụ", "", true],
      ["soup", "Món canh", "", true],
      ["noodles", "Món nước"],
      ["porridge", "Món soup"],
      ["vegetarian", "Món chay"],
    ].map(([id, label, choiceGroup, autoSelect]) => ({ id, label, labelEn: GROUP_LABELS_EN[id], ...(choiceGroup ? { choiceGroup } : {}), ...(autoSelect ? { autoSelect: true } : {}) })),
  },
  {
    id: "dinner",
    label: "Buổi chiều",
    labelEn: "Afternoon",
    required: false,
    choiceGroups: [
      { id: "main", label: "Món chính", labelEn: "Main dish", required: true },
      { id: "stir_fry", label: "Món xào", labelEn: "Stir-fried dish", required: true },
    ],
    options: [
      ["rice_1", "Món chính · Lựa chọn 1", "main"],
      ["rice_2", "Món chính · Lựa chọn 2", "main"],
      ["stir_fry_1", "Món xào · Lựa chọn 1", "stir_fry"],
      ["stir_fry_2", "Món xào · Lựa chọn 2", "stir_fry"],
      ["side_dish", "Món phụ", "", true],
      ["soup", "Món canh", "", true],
      ["noodles", "Món nước"],
      ["savory_stir_fry", "Món xào mặn", "", true],
      ["porridge", "Món soup"],
      ["vegetarian", "Món chay"],
    ].map(([id, label, choiceGroup, autoSelect]) => ({ id, label, labelEn: GROUP_LABELS_EN[id], ...(choiceGroup ? { choiceGroup } : {}), ...(autoSelect ? { autoSelect: true } : {}) })),
  },
];

export const EXPERT_STRUCTURE = [
  {
    id: "breakfast",
    label: "Buổi sáng",
    labelEn: "Breakfast",
    required: true,
    autoSelect: true,
    options: [{ id: "breakfast", label: "Thực đơn sáng", labelEn: GROUP_LABELS_EN.breakfast }],
  },
  {
    id: "lunch",
    label: "Buổi trưa",
    labelEn: "Lunch",
    required: true,
    choiceGroups: [
      { id: "main", label: "Thực đơn", labelEn: "Menu", required: true },
    ],
    options: [
      { id: "main_1", label: "Thực đơn 1", choiceGroup: "main" },
      { id: "main_2", label: "Thực đơn 2", choiceGroup: "main" },
      { id: "stir_fry", label: "Món xào", autoSelect: true },
      { id: "soup", label: "Món canh", autoSelect: true },
      { id: "vegetarian", label: "Món chay" },
    ].map((option) => ({ ...option, labelEn: GROUP_LABELS_EN[option.id] })),
  },
];

const cellText = (value) => String(value ?? "").replace(/\r/g, "").trim();

function parseDish(value, bilingual = false) {
  const lines = cellText(value).split("\n").map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  return {
    name: lines[0],
    nameEn: bilingual ? lines.slice(1).join(" ") : "",
    subtitle: "",
    subtitleEn: "",
    image: "",
  };
}

const addDish = (meals, period, optionId, value, bilingual = false) => {
  const dish = parseDish(value, bilingual);
  if (!dish) return;
  meals[period] ||= {};
  meals[period][optionId] ||= [];
  meals[period][optionId].push(dish);
};

const addEmployeeVegetarianDishes = (meals, period, value) => {
  const dish = parseDish(value);
  if (!dish) return;

  const names = dish.name.split(/\s+\+\s+/).map((name) => name.trim()).filter(Boolean);
  meals[period] ||= {};
  meals[period].vegetarian ||= [];
  names.forEach((name) => meals[period].vegetarian.push({ ...dish, name }));
};

const addExpertMenuDishes = (meals, optionId, value) => {
  const lines = cellText(value).split("\n").map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return;
  const names = lines[0].split(/\s+\+\s+/).map((name) => name.trim()).filter(Boolean);
  const namesEn = lines.slice(1).join(" ").split(/\s+\+\s+/).map((name) => name.trim()).filter(Boolean);
  meals.lunch ||= {};
  meals.lunch[optionId] ||= [];
  names.forEach((name, index) => meals.lunch[optionId].push({
    name,
    nameEn: namesEn[index] || "",
    subtitle: "",
    subtitleEn: "",
    image: "",
  }));
};

function parseEmployee(rows) {
  const mealsByDay = Array.from({ length: 6 }, () => ({}));
  for (let day = 0; day < 6; day += 1) {
    const lunch = rows[5 + day] || [];
    const dinner = rows[14 + day] || [];
    const add = (period, option, value) => addDish(mealsByDay[day], period, option, value);

    add("lunch", "rice_1", lunch[1]);
    add("lunch", "rice_2", lunch[2]);
    add("lunch", "side_dish", lunch[3]);
    add("lunch", "stir_fry_1", lunch[4]);
    add("lunch", "stir_fry_2", lunch[5]);
    add("lunch", "soup", lunch[6]);
    add("lunch", "noodles", lunch[7]);
    add("lunch", "porridge", lunch[8]);
    addEmployeeVegetarianDishes(mealsByDay[day], "lunch", lunch[9]);

    add("dinner", "rice_1", dinner[1]);
    add("dinner", "rice_2", dinner[2]);
    add("dinner", "side_dish", dinner[3]);
    add("dinner", "stir_fry_1", dinner[4]);
    add("dinner", "stir_fry_2", dinner[5]);
    add("dinner", "soup", dinner[6]);
    add("dinner", "noodles", dinner[7]);
    add("dinner", "savory_stir_fry", dinner[8]);
    add("dinner", "porridge", dinner[9]);
    addEmployeeVegetarianDishes(mealsByDay[day], "dinner", dinner[10]);
  }
  return { mealsByDay, mealStructure: EMPLOYEE_STRUCTURE };
}

function parseExpert(rows) {
  const mealsByDay = Array.from({ length: 6 }, () => ({}));
  for (let day = 0; day < 6; day += 1) {
    const breakfast = rows[3] || [];
    const lunch = rows[6 + day] || [];
    addDish(mealsByDay[day], "breakfast", "breakfast", breakfast[day + 1], true);
    addExpertMenuDishes(mealsByDay[day], "main_1", lunch[1]);
    addExpertMenuDishes(mealsByDay[day], "main_2", lunch[2]);
    addDish(mealsByDay[day], "lunch", "stir_fry", lunch[3], true);
    addDish(mealsByDay[day], "lunch", "soup", lunch[4], true);
    addExpertMenuDishes(mealsByDay[day], "vegetarian", lunch[5]);
  }
  return { mealsByDay, mealStructure: EXPERT_STRUCTURE };
}

export async function importMenuExcel(file, guestType) {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!worksheet) throw new Error("File Excel không có sheet dữ liệu.");
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "", raw: false });
  const result = guestType === "expert" ? parseExpert(rows) : parseEmployee(rows);
  if (!result.mealsByDay.some((day) => Object.values(day).some((period) => Object.values(period).some((items) => items.length)))) {
    throw new Error("Không tìm thấy món ăn theo mẫu Excel này.");
  }
  return result;
}
