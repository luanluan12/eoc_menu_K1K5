const moment = require("moment-timezone");

const TIME_ZONE = "Asia/Ho_Chi_Minh";

function getMealPeriodAt(date = new Date(), guestType = "employee") {
  const localTime = moment(date).tz(TIME_ZONE);
  const minutes = localTime.hours() * 60 + localTime.minutes();

  if (guestType === "expert" && minutes >= 5 * 60 && minutes < 9 * 60) return "breakfast";
  if (minutes >= 6 * 60 && minutes < 15 * 60) return "lunch";
  if (minutes >= 15 * 60 && minutes < 21 * 60) return "dinner";
  return null;
}

function getMealsForPeriod(day, period, guestType = "employee") {
  const legacyPeriod = getLegacyReceivedPeriod(day, guestType);
  const unassignedPeriod =
    legacyPeriod === "lunch" || legacyPeriod === "dinner"
      ? legacyPeriod
      : "lunch";
  const mains = (day.mains || []).filter(
    (item) =>
      item.mealPeriod === period ||
      (!item.mealPeriod && unassignedPeriod === period),
  );

  return {
    mains,
    drink: unassignedPeriod === period ? day.drink || null : null,
    soup: unassignedPeriod === period ? day.soup || null : null,
  };
}

function getOrderedMealPeriods(day, guestType = "employee") {
  const periods = new Set();
  const legacyPeriod = getLegacyReceivedPeriod(day, guestType);
  const unassignedPeriod =
    legacyPeriod === "lunch" || legacyPeriod === "dinner"
      ? legacyPeriod
      : "lunch";

  for (const item of day.mains || []) {
    periods.add(item.mealPeriod || unassignedPeriod);
  }

  if (day.drink || day.soup) periods.add(unassignedPeriod);

  return [...periods];
}

function getLegacyReceivedPeriod(day, guestType = "employee") {
  if (!day.received || day.receivedBreakfast || day.receivedLunch || day.receivedDinner) return null;
  if (!day.receivedAt) return "all";

  return getMealPeriodAt(day.receivedAt, guestType) || "all";
}

function isPeriodReceived(day, period, guestType = "employee") {
  if (period === "breakfast" && day.receivedBreakfast) return true;
  if (period === "lunch" && day.receivedLunch) return true;
  if (period === "dinner" && day.receivedDinner) return true;

  const legacyPeriod = getLegacyReceivedPeriod(day, guestType);
  return legacyPeriod === "all" || legacyPeriod === period;
}

function getReceivedPeriods(day, guestType = "employee") {
  const periods = [];

  for (const period of ["breakfast", "lunch", "dinner"]) {
    const isReceived = period === "breakfast" ? day.receivedBreakfast : period === "lunch" ? day.receivedLunch : day.receivedDinner;
    if (isReceived) periods.push(period);
  }

  if (periods.length > 0) return periods;

  const legacyPeriod = getLegacyReceivedPeriod(day, guestType);
  if (legacyPeriod === "all") return ["lunch"];
  return legacyPeriod ? [legacyPeriod] : [];
}

function getUnreceivedMeals(day, guestType = "employee") {
  const legacyPeriod = getLegacyReceivedPeriod(day, guestType);
  const unassignedPeriod =
    legacyPeriod === "lunch" || legacyPeriod === "dinner"
      ? legacyPeriod
      : "lunch";
  const mains = (day.mains || []).filter((item) => {
    const period = item.mealPeriod || unassignedPeriod;
    return !isPeriodReceived(day, period, guestType);
  });

  return {
    mains,
    drink:
      unassignedPeriod === "lunch" && !isPeriodReceived(day, "lunch", guestType)
        ? day.drink || null
        : null,
    soup:
      unassignedPeriod === "lunch" && !isPeriodReceived(day, "lunch", guestType)
        ? day.soup || null
        : null,
  };
}

function hasAnyReceivedPeriod(day) {
  return day.received || day.receivedBreakfast || day.receivedLunch || day.receivedDinner;
}

function markPeriodReceived(day, period, receivedAt = new Date(), guestType = "employee") {
  const legacyPeriod = getLegacyReceivedPeriod(day, guestType);

  if (legacyPeriod === "all" || legacyPeriod === "lunch") {
    day.receivedLunch = true;
    day.receivedLunchAt = day.receivedAt || receivedAt;
  }
  if (legacyPeriod === "all" || legacyPeriod === "dinner") {
    day.receivedDinner = true;
    day.receivedDinnerAt = day.receivedAt || receivedAt;
  }

  if (period === "breakfast") {
    day.receivedBreakfast = true;
    day.receivedBreakfastAt = receivedAt;
  } else if (period === "lunch") {
    day.receivedLunch = true;
    day.receivedLunchAt = receivedAt;
  } else {
    day.receivedDinner = true;
    day.receivedDinnerAt = receivedAt;
  }

  const orderedPeriods = getOrderedMealPeriods(day, guestType);
  day.received =
    orderedPeriods.length > 0 &&
    orderedPeriods.every((orderedPeriod) => isPeriodReceived(day, orderedPeriod, guestType));

  if (day.received) {
    const receivedTimes = [day.receivedBreakfastAt, day.receivedLunchAt, day.receivedDinnerAt]
      .filter(Boolean)
      .map((value) => new Date(value).getTime());
    day.receivedAt = receivedTimes.length
      ? new Date(Math.max(...receivedTimes))
      : receivedAt;
  } else {
    day.receivedAt = null;
  }
}

module.exports = {
  getMealPeriodAt,
  getMealsForPeriod,
  getOrderedMealPeriods,
  getReceivedPeriods,
  getUnreceivedMeals,
  hasAnyReceivedPeriod,
  isPeriodReceived,
  markPeriodReceived,
};
