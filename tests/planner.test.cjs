const { test } = require('node:test');
const assert = require('node:assert/strict');
const { workCalendar, plan, vacationOptions } = require('../planner.js');

test('2026 in Bayern, Planungsbeginn eingeschlossen', () => {
  assert.deepEqual(workCalendar('2026-01-01'), { pastDays: 0, openDays: 247, mandatory: 3, weeks: 52 });
  assert.deepEqual(workCalendar('2026-12-22'), { pastDays: 245, openDays: 2, mandatory: 3, weeks: 1 });
});

test('Betriebsschließung bleibt im Arbeitskalender ausgespart', () => {
  for (const [day, expected] of [[24, 3], [25, 3], [26, 3], [27, 3], [28, 3], [29, 2], [30, 1], [31, 0]]) {
    const calendar = workCalendar('2026-12-' + day);
    assert.equal(calendar.openDays, 0);
    assert.equal(calendar.mandatory, expected);
    assert.equal(calendar.weeks, 0);
  }
  assert.equal(workCalendar('2025-12-24').mandatory, 2);
});

test('bewegliche und örtliche Feiertage', () => {
  for (const [start, next] of [['04-03', '04-07'], ['05-14', '05-15'], ['05-25', '05-26'], ['06-04', '06-05']]) {
    assert.equal(workCalendar('2026-' + start).openDays, workCalendar('2026-' + next).openDays);
  }
  const base = workCalendar('2025-08-01', { assumption: false }).openDays;
  assert.equal(workCalendar('2025-08-01').openDays, base - 1);
  assert.equal(workCalendar('2025-08-01', { assumption: true }).openDays, base - 1);
  assert.equal(workCalendar('2025-08-01', { augsburg: true }).openDays, base - 2);
  assert.equal(workCalendar('2026-08-01').openDays, workCalendar('2026-08-01', { augsburg: true }).openDays);
});

test('Resturlaub ist vollständig frei verfügbar, halbe Tage bleiben teilbar', () => {
  const calendar = workCalendar('2026-12-22');
  assert.equal(plan(calendar, 0, 0, 0).homeMinutes, 480);
  assert.equal(plan(calendar, 2, 0, 0).workDays, 0);
  assert.equal(plan(calendar, 0.5, 0, 0).homeMinutes, 360);
  assert.equal(plan(calendar, 5, 0, 0).workDays, 0);
  assert.equal(plan(calendar, 20, 0, 0).workDays, 0);
  assert.deepEqual(vacationOptions(calendar, 1.5), [0, 0.5, 1, 1.5]);
  assert.deepEqual(vacationOptions(calendar, 3), [0, 1, 2, 3]);
  assert.deepEqual(vacationOptions(calendar, 2), [0, 1, 2]);
});

test('Jahresgrenze, Büroüberschuss und unerreichbare Quote', () => {
  const calendar = { openDays: 2, mandatory: 0, weeks: 2 };
  assert.deepEqual(plan(calendar, 0, 46, 40), {
    workDays: 2, homeMinutes: 660, officeMinutes: 300, weekly: 330, unreachable: false,
  });
  assert.equal(plan(calendar, 0, 160, 40).homeMinutes, 960);
  assert.equal(plan(calendar, 0, 40, 56).unreachable, false);
  assert.equal(plan(calendar, 0, 40, 57).unreachable, true);
  assert.equal(plan(calendar, 0, 40, 57).homeMinutes, 0);
  assert.equal(plan(workCalendar('2026-12-31'), 0, 40, 40).weekly, 0);
});

test('Bereits verbuchter Betriebsurlaub verändert den freien Resturlaub nicht', () => {
  const calendar = { openDays: 10, mandatory: 3, weeks: 2 };
  const options = vacationOptions(calendar, 3);
  assert.deepEqual(options, [0, 1, 2, 3]);
  const results = options.map(days => plan(calendar, days, 100, 100));
  assert.deepEqual(results.map(result => result.workDays), [10, 9, 8, 7]);
  assert.deepEqual(results.map(result => result.homeMinutes / 60), [40, 36, 32, 28]);
  for (const days of options) {
    assert.deepEqual(plan(calendar, days, 100, 100), plan({ ...calendar, mandatory: 0 }, days, 100, 100));
  }
  assert.deepEqual(vacationOptions(calendar, 0), [0]);
});

test('Höchstquote und Wochenbudget werden auf volle Minuten abgerundet', () => {
  const calendar = { openDays: 13, mandatory: 3, weeks: 4 };
  for (const home of [0, 28.17, 100, 140.14, 220.03]) {
    for (const leave of [0, 3, 4.5, 16, 25]) {
      const p = plan(calendar, leave, 100, home);
      assert.equal(p.weekly, Math.floor(p.homeMinutes / 4));
      assert.equal(p.homeMinutes + p.officeMinutes, p.workDays * 480);
      if (p.unreachable) { assert.equal(p.homeMinutes, 0); continue; }
      const limit = (100 + home + p.workDays * 8) * 30;
      assert.ok(home * 60 + p.homeMinutes <= limit + 1e-8);
      assert.ok(p.officeMinutes === 0 || home * 60 + p.homeMinutes + 1 > limit);
    }
  }
});

test('Manuelle Gleittage reduzieren Arbeitszeit und HO zusätzlich zum freien Urlaub', () => {
  const calendar = { openDays: 10, mandatory: 3, weeks: 2 };
  assert.equal(plan(calendar, 2, 100, 100, 1).workDays, 7);
  assert.equal(plan(calendar, 2, 100, 100, 1).homeMinutes, 28 * 60);
  assert.equal(plan(calendar, 2, 100, 100, 0.5).workDays, 7.5);
  assert.equal(plan(calendar, 2, 100, 100, 20).workDays, 0);
  assert.deepEqual(plan(calendar, 2, 100, 100), plan(calendar, 2, 100, 100, 0));
});
