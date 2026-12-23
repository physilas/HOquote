(() => {
  'use strict';
  const { workCalendar, plan, vacationOptions } = TagwerkPlanner;

  const $ = id => document.getElementById(id);
  const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
  const fmt = value => number.format(value);
  const dayWord = count => count === 1 ? 'Tag' : 'Tage';
  function localDate() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  }
  const today = localDate();
  const year = Number(today.slice(0, 4));
  const storeKey = 'tagwerk-v1:' + new URL('.', location.href).pathname + year;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch { /* Storage is optional. */ }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !value.startsWith(year + '-')) return false;
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  const settings = {
    start: validDate(saved.start) ? saved.start : today,
    assumption: saved.assumption !== false,
    augsburg: saved.augsburg === true,
  };
  let calendar = workCalendar(settings.start, settings);
  let customLeave = saved.customLeave === true;
  const fields = ['office', 'home', 'ratio', 'total', 'leave', 'flex'];
  for (const id of fields) {
    if (typeof saved[id] === 'string') $(id).value = saved[id];
  }
  if (!customLeave) $('leave').value = '0';
  if (saved.mode === 'ratio') document.querySelector('[name="mode"][value="ratio"]').checked = true;

  function save(mode) {
    const values = Object.fromEntries(fields.map(id => [id, $(id).value]));
    try {
      localStorage.setItem(storeKey, JSON.stringify({ ...settings, ...values, mode, customLeave, leaveBasis: 'discretionary' }));
    } catch { /* The planner also works without persistent storage. */ }
  }

  function timeParts(minutes) {
    const days = Math.floor(minutes / 480);
    const hours = Math.floor(minutes % 480 / 60);
    const rest = minutes % 60;
    const parts = [];
    if (days || minutes === 0) parts.push([days, dayWord(days)]);
    if (hours) parts.push([hours, 'Std.']);
    if (rest) parts.push([rest, 'Min.']);
    return parts;
  }
  const timeText = minutes => timeParts(minutes).map(part => part.join(' ')).join(' ');
  const hoursText = minutes => fmt(Math.floor(minutes / 60)) + ' Std.'
    + (minutes % 60 ? ' ' + fmt(minutes % 60) + ' Min.' : '');
  function showTime(id, minutes) {
    const [[value, unit], ...rest] = timeParts(minutes);
    const label = document.createElement('span');
    label.className = 'value-unit';
    label.textContent = unit;
    const extra = document.createElement('span');
    extra.className = 'value-remainder';
    extra.textContent = rest.map(part => part.join(' ')).join(' ');
    $(id).replaceChildren(String(value), ' ', label, ' ', extra);
  }

  function showNotice(messages) {
    $('notice').textContent = messages.join(' ');
    $('notice').hidden = messages.length === 0;
  }

  function renderTable(leave, office, home, estimated, flexDays) {
    const rows = document.createDocumentFragment();
    for (const days of vacationOptions(calendar, leave)) {
      const result = plan(calendar, days, office, home, flexDays);
      const row = document.createElement('tr');
      if (days === leave) row.className = 'planned-leave';
      const values = [fmt(days) + ' ' + dayWord(days), fmt(result.workDays),
        result.unreachable ? '50 % unerreichbar' : hoursText(result.homeMinutes),
        result.unreachable ? '–' : hoursText(result.weekly)];
      values.forEach((value, index) => {
        const cell = document.createElement(index ? 'td' : 'th');
        if (!index) cell.scope = 'row';
        cell.textContent = value;
        row.append(cell);
      });
      rows.append(row);
    }
    $('rows').replaceChildren(rows);
    let note = 'Verglichen werden deine frei verfügbaren Urlaubstage. Der Betriebsurlaub ist bereits verbucht.';
    if (flexDays) note += ' In jeder Variante sind ' + fmt(flexDays) + ' ' + dayWord(flexDays) + ' Gleitzeit eingeplant.';
    const availableDays = Math.max(0, calendar.openDays - flexDays);
    if (leave > availableDays) note += ' Bis Jahresende passen höchstens ' + fmt(availableDays)
      + ' ' + dayWord(availableDays) + ' freier Urlaub in den Kalender.';
    if (estimated) note += ' Die Homeoffice-Werte sind geschätzt.';
    $('comparison-note').textContent = note;
  }

  let edited = false;
  function update() {
    const date = new Date(settings.start + 'T12:00:00Z');
    const dateLabel = (d, options) => d.toLocaleDateString('de-DE', { ...options, timeZone: 'UTC' });
    $('header-date').textContent = dateLabel(date, { day: 'numeric', month: 'short', year: 'numeric' });
    $('year').textContent = year;
    $('use-today').hidden = settings.start === localDate();
    const yesterday = new Date(date.getTime() - 86400000);
    $('input-date').textContent = settings.start.endsWith('-01-01')
      ? 'Stundenstand zum Jahresbeginn: 0 Stunden.'
      : 'Stundenstand bis ' + dateLabel(yesterday, { day: 'numeric', month: 'long', year: 'numeric' });
    const mode = document.querySelector('[name="mode"]:checked').value;
    $('estimate').hidden = mode !== 'ratio';
    $('ratio-fields').hidden = mode !== 'ratio';
    $('hours-fields').hidden = mode !== 'hours';
    $('leave-hint').textContent = 'Betriebsurlaub ist bereits als genommener Urlaub verbucht.';
    const messages = [];
    for (const id of fields) $(id).removeAttribute('aria-invalid');
    function read(id, max, label, halfDays = false) {
      const raw = $(id).value.trim();
      const isTime = ['office', 'home'].includes(id) && /^\d+:[0-5]\d$/.test(raw);
      const value = isTime ? TagwerkPhotoParser.hours(raw) : Number(raw.replace(',', '.'));
      if ((!isTime && !/^(?:\d+(?:[,.]\d*)?|[,.]\d+)$/.test(raw)) || !Number.isFinite(value) || value > max || (halfDays && !Number.isInteger(2 * value))) {
        $(id).setAttribute('aria-invalid', 'true');
        messages.push(label + (halfDays ? ' bitte in ganzen oder halben Tagen von 0 bis ' : ' bitte als Zahl von 0 bis ') + max + ' eingeben.');
        return 0;
      }
      return value;
    }
    const leave = read('leave', 366, 'Resturlaub', true);
    const flexDays = read('flex', 366, 'Gleittage', true);
    let office, home;
    const estimated = mode === 'ratio' && $('total').value.trim() === '';
    if (mode === 'ratio') {
      const ratio = read('ratio', 100, 'Die Quote');
      const total = estimated ? calendar.pastDays * 8 : read('total', 8784, 'Gesamtstunden');
      home = total * ratio / 100;
      office = total - home;
      $('estimate').textContent = estimated
        ? 'Geschätzt mit ' + fmt(total) + ' h (8 h je Arbeitstag vor Planungsbeginn, ohne frühere Fehl- und Urlaubstage).'
        : 'Berechnet mit deinen Gesamtstunden und der eingetragenen Quote.';
    } else {
      office = read('office', 8784, 'Bürostunden');
      home = read('home', 8784, 'Homeoffice-Stunden');
    }
    if (messages.length) {
      for (const id of ['home-result', 'week-result', 'office-result', 'remaining-label', 'week-note']) $(id).textContent = '–';
      $('allocation-bar').style.width = '0%';
      $('live-label').textContent = 'Eingabe prüfen';
      $('rows').replaceChildren();
      $('comparison-note').textContent = 'Bitte prüfe deine Angaben.';
      showNotice(messages);
      $('spoken-result').textContent = messages.join(' ');
      return;
    }
    if (leave + flexDays > calendar.openDays) {
      const excess = leave + flexDays - calendar.openDays;
      messages.push(fmt(excess) + (excess === 1 ? ' freier Tag passt' : ' freie Tage passen') + ' nicht mehr ins Arbeitsjahr.');
    }
    const result = plan(calendar, leave, office, home, flexDays);
    if (result.unreachable) messages.push('Die Jahresquote bleibt selbst dann über 50 %, wenn du alle verbleibenden Stunden im Büro arbeitest.');
    $('live-label').textContent = estimated ? 'Geschätzt' : 'Live berechnet';
    showTime('home-result', result.homeMinutes);
    showTime('week-result', result.weekly);
    showTime('office-result', result.officeMinutes);
    const share = result.workDays ? 100 * result.homeMinutes / (result.workDays * 480) : 0;
    $('allocation-bar').style.width = share + '%';
    $('remaining-label').textContent = fmt(result.workDays) + (result.workDays === 1 ? ' Arbeitstag übrig' : ' Arbeitstage übrig');
    $('week-note').textContent = 'Ø über ' + calendar.weeks + (calendar.weeks === 1 ? ' Arbeitswoche' : ' Arbeitswochen');
    $('week-note').title = 'Kalenderwochen mit mindestens einem offenen Arbeitstag vor Abzug des frei planbaren Urlaubs.';
    showNotice(messages);
    $('spoken-result').textContent = (estimated ? 'Geschätztes Homeoffice: ' : 'Homeoffice: ') + timeText(result.homeMinutes)
      + ', pro Woche ' + timeText(result.weekly) + '. Im Büro: ' + timeText(result.officeMinutes) + '. ' + messages.join(' ');
    if ($('vergleich').open) renderTable(leave, office, home, estimated, flexDays);
    if (edited) save(mode);
  }

  for (const id of fields) $(id).addEventListener('input', () => {
    edited = true;
    if (id === 'leave') customLeave = true;
    update();
  });
  document.querySelectorAll('[name="mode"]').forEach(radio => radio.addEventListener('change', () => { edited = true; update(); }));

  const comparison = $('vergleich');
  function syncComparison() {
    $('nav-compare').removeAttribute('aria-current');
    $('nav-overview').removeAttribute('aria-current');
    $(comparison.open ? 'nav-compare' : 'nav-overview').setAttribute('aria-current', 'location');
    if (comparison.open) update();
  }
  comparison.addEventListener('toggle', syncComparison);
  $('nav-compare').addEventListener('click', () => { comparison.open = true; });
  $('nav-overview').addEventListener('click', () => { comparison.open = false; });
  if (location.hash === '#vergleich') comparison.open = true;

  function openCalendar() {
    $('start').min = year + '-01-01';
    $('start').max = year + '-12-31';
    $('start').value = settings.start;
    $('augsburg').checked = settings.augsburg;
    $('assumption').checked = settings.augsburg || settings.assumption;
    $('assumption').disabled = settings.augsburg;
    $('calendar-dialog').showModal();
  }
  $('augsburg').addEventListener('change', () => {
    $('assumption').disabled = $('augsburg').checked;
    if ($('augsburg').checked) $('assumption').checked = true;
  });
  $('use-today').addEventListener('click', () => {
    settings.start = localDate();
    calendar = workCalendar(settings.start, settings);
    if (!customLeave) $('leave').value = '0';
    edited = true;
    update();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (new Date().getFullYear() !== year) return location.reload();
    $('use-today').hidden = settings.start === localDate();
  });
  $('open-calendar').addEventListener('click', openCalendar);
  $('region-button').addEventListener('click', openCalendar);
  $('calendar-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!validDate($('start').value)) return;
    edited = true;
    Object.assign(settings, { start: $('start').value, assumption: $('assumption').checked, augsburg: $('augsburg').checked });
    calendar = workCalendar(settings.start, settings);
    if (!customLeave) $('leave').value = '0';
    $('calendar-dialog').close();
    update();
  });
  document.querySelectorAll('.dialog-close').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));

  TagwerkPhoto.init(values => {
    $('office').value = values.officeInput;
    $('home').value = values.homeInput;
    $('ratio').value = fmt(values.ratio);
    $('total').value = (values.office + values.home).toLocaleString('de-DE', { useGrouping: false, maximumFractionDigits: 4 });
    if (values.freeLeave !== null) {
      $('leave').value = fmt(values.freeLeave);
      customLeave = true;
    }
    document.querySelector('[name="mode"][value="hours"]').checked = true;
    settings.start = localDate();
    calendar = workCalendar(settings.start, settings);
    edited = true;
    update();
  });

  let installEvent;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installEvent = event;
  });
  $('install').addEventListener('click', async () => {
    if (!installEvent) return $('install-dialog').showModal();
    const event = installEvent;
    installEvent = null;
    try { await event.prompt(); } catch { $('install-dialog').showModal(); }
  });
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('install').hidden = true;
  window.addEventListener('appinstalled', () => { $('install').hidden = true; });
  if (location.protocol !== 'file:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {
    $('install-dialog').insertAdjacentHTML('beforeend', '<p>Offline-Speicherung ist in diesem Browser gerade nicht verfügbar.</p>');
  });
  update();
})();
