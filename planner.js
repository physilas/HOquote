const TagwerkPlanner = (() => {
  'use strict';

  // UTC day numbers keep calendar arithmetic independent of daylight-saving changes.
  const DAY = 86_400_000;
  const MINUTES_PER_DAY = 480;
  const dayNumber = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;

  function easterSunday(year) {
    // Gregorian computus (Meeus/Jones/Butcher).
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const value = h + l - 7 * m + 114;
    return dayNumber(year, Math.floor(value / 31), value % 31 + 1);
  }

  function workCalendar(start, { assumption = false, augsburg = false } = {}) {
    const [year, month, day] = start.split('-').map(Number);
    const first = dayNumber(year, month, day);
    const easter = easterSunday(year);
    const holidays = new Set([
      dayNumber(year, 1, 1), dayNumber(year, 1, 6), easter - 2, easter + 1,
      dayNumber(year, 5, 1), easter + 39, easter + 50, easter + 60,
      dayNumber(year, 10, 3), dayNumber(year, 11, 1),
      dayNumber(year, 12, 25), dayNumber(year, 12, 26),
    ]);
    if (assumption) holidays.add(dayNumber(year, 8, 15));
    if (augsburg) {
      holidays.add(dayNumber(year, 8, 8));
      holidays.add(dayNumber(year, 8, 15));
    }

    const closure = dayNumber(year, 12, 24);
    const last = dayNumber(year, 12, 31);
    const weeks = new Set();
    let pastDays = 0, openDays = 0, mandatory = 0;
    for (let date = dayNumber(year, 1, 1); date <= last; date++) {
      const weekday = (date + 3) % 7; // Monday is zero.
      if (weekday >= 5 || holidays.has(date)) continue;
      if (date >= closure) {
        if (date >= first && date > closure && date < last) mandatory++;
      } else if (date < first) {
        pastDays++;
      } else {
        openDays++;
        weeks.add(date - weekday);
      }
    }
    return { pastDays, openDays, mandatory, weeks: weeks.size };
  }

  function plan(calendar, leave, office, home) {
    const discretionary = Math.max(0, leave - calendar.mandatory);
    const workDays = Math.max(0, calendar.openDays - discretionary);
    const remaining = workDays * MINUTES_PER_DAY;
    // H + x <= (H + O + remaining) / 2. Floor the allowance to whole minutes.
    const budget = Math.floor((remaining + (office - home) * 60) / 2 + 1e-8);
    const homeMinutes = Math.min(remaining, Math.max(0, budget));
    return {
      workDays, homeMinutes, officeMinutes: remaining - homeMinutes,
      weekly: calendar.weeks ? Math.floor(homeMinutes / calendar.weeks) : 0,
      unreachable: (home - office) * 60 > remaining + 1e-8,
    };
  }

  function vacationOptions(calendar, leave) {
    const min = calendar.mandatory;
    const max = Math.min(calendar.openDays + min, Math.max(min, leave));
    const options = [max];
    const step = Number.isInteger(max) ? 1 : 0.5;
    for (let days = max - step; days >= min; days -= step) options.push(days);
    return options;
  }

  return { workCalendar, plan, vacationOptions };
})();

if (typeof module !== 'undefined') module.exports = TagwerkPlanner;
