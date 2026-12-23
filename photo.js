const TagwerkPhoto = (() => {
  'use strict';

  const scripts = new Map();
  function loadScript(url) {
    if (scripts.has(url)) return scripts.get(url);
    const loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => fail(), 30000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        reject(new Error('Die Fotoerkennung konnte nicht geladen werden. Bitte prüfe die Internetverbindung und versuche es erneut.'));
      }
      script.src = url;
      script.crossOrigin = 'anonymous';
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => { scripts.delete(url); throw error; });
    scripts.set(url, loading);
    return loading;
  }

  async function limited(promise, message) {
    let timer;
    try {
      return await Promise.race([promise, new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(message)), 90000);
      })]);
    } finally { clearTimeout(timer); }
  }

  async function imageCanvas(file) {
    let blob = file;
    async function decode() {
      const url = URL.createObjectURL(blob);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, 2600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas;
      } finally { URL.revokeObjectURL(url); }
    }
    try { return await decode(); }
    catch {
      if (!/heic|heif/i.test(file.type + file.name)) {
        throw new Error('Das Foto lässt sich nicht öffnen. Bitte ein JPEG-, PNG- oder HEIC-Foto auswählen.');
      }
      await loadScript('https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js');
      try {
        blob = await limited(window.HeicTo({ blob: file, type: 'image/png' }), 'Das HEIC-Foto konnte nicht rechtzeitig umgewandelt werden. Bitte erneut als JPEG fotografieren.');
        return await decode();
      } catch {
        throw new Error('Dieses HEIC-Foto lässt sich nicht öffnen. Bitte als JPEG auswählen oder direkt über „Tabelle fotografieren“ aufnehmen.');
      }
    }
  }

  function rotate(canvas, degrees) {
    const result = document.createElement('canvas');
    const radians = degrees * Math.PI / 180;
    const cosine = Math.abs(Math.cos(radians)), sine = Math.abs(Math.sin(radians));
    result.width = Math.round(canvas.width * cosine + canvas.height * sine);
    result.height = Math.round(canvas.width * sine + canvas.height * cosine);
    const context = result.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, result.width, result.height);
    context.translate(result.width / 2, result.height / 2);
    context.rotate(degrees * Math.PI / 180);
    context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    return result;
  }

  function greenCell(canvas) {
    const sample = document.createElement('canvas');
    const scale = Math.min(1, 420 / Math.max(canvas.width, canvas.height));
    sample.width = Math.round(canvas.width * scale);
    sample.height = Math.round(canvas.height * scale);
    const pixels = sample.getContext('2d', { willReadFrequently: true });
    pixels.drawImage(canvas, 0, 0, sample.width, sample.height);
    const { data } = pixels.getImageData(0, 0, sample.width, sample.height);
    const mask = new Uint8Array(sample.width * sample.height);
    for (let i = 0; i < mask.length; i++) {
      const [r, g, b] = data.subarray(i * 4, i * 4 + 3);
      mask[i] = g > 55 && g > r * 1.5 && g > b * 1.35 && g - Math.min(r, b) > 35 ? 1 : 0;
    }
    let largest = null;
    for (let start = 0; start < mask.length; start++) {
      if (!mask[start]) continue;
      const queue = [start];
      mask[start] = 0;
      let left = sample.width, right = 0, top = sample.height, bottom = 0;
      let sumX = 0, sumY = 0, sumXX = 0, sumXY = 0;
      for (let position = 0; position < queue.length; position++) {
        const index = queue[position], x = index % sample.width, y = Math.floor(index / sample.width);
        sumX += x; sumY += y; sumXX += x * x; sumXY += x * y;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
        const neighbors = [index - sample.width, index + sample.width];
        if (x > 0) neighbors.push(index - 1);
        if (x < sample.width - 1) neighbors.push(index + 1);
        for (const neighbor of neighbors) {
          if (mask[neighbor]) { mask[neighbor] = 0; queue.push(neighbor); }
        }
      }
      const width = right - left + 1, height = bottom - top + 1;
      if (queue.length < 45 || queue.length < width * height * 0.55) continue;
      if (!largest || largest.area < queue.length) {
        const slope = (sumXY - sumX * sumY / queue.length) / (sumXX - sumX * sumX / queue.length);
        largest = { x: left / scale, y: top / scale, width: width / scale, height: height / scale, area: queue.length, slope };
      }
    }
    return largest;
  }

  function rowCrop(canvas, cell) {
    const top = Math.max(0, cell.y - cell.height * 1.5);
    const bottom = Math.min(canvas.height, cell.y + cell.height * 3);
    return { x: 0, y: top, width: canvas.width, height: bottom - top };
  }

  function cropCanvas(source, crop, textOnly = false) {
    const result = document.createElement('canvas');
    const sourceCell = greenCell(source);
    if (textOnly && sourceCell) {
      const top = Math.max(crop.y, sourceCell.y + sourceCell.height * 0.1);
      const bottom = Math.min(crop.y + crop.height, sourceCell.y + sourceCell.height * 0.95);
      if (bottom > top) crop = { ...crop, y: top, height: bottom - top };
    }
    const scale = Math.min(2, 3600 / crop.width, 3200 / crop.height);
    result.width = Math.max(1, Math.round(crop.width * scale));
    result.height = Math.max(1, Math.round(crop.height * scale));
    const context = result.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, result.width, result.height);
    context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, result.width, result.height);
    const cell = greenCell(result);
    if (cell) context.fillRect(cell.x - 4, cell.y - 4, cell.width + 8, cell.height + 8);
    const pixels = context.getImageData(0, 0, result.width, result.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
      if (g > r * 1.4 && g > b * 1.25) pixels.data.fill(255, i, i + 3);
    }
    context.putImageData(pixels, 0, 0);
    return result;
  }

  function enhance(canvas) {
    const result = document.createElement('canvas');
    const scale = Math.min(1, 2400 / canvas.width, 1800 / canvas.height);
    result.width = Math.round(canvas.width * scale);
    result.height = Math.round(canvas.height * scale);
    const context = result.getContext('2d', { willReadFrequently: true });
    context.drawImage(canvas, 0, 0, result.width, result.height);
    const pixels = context.getImageData(0, 0, result.width, result.height);
    const grey = new Uint8Array(result.width * result.height);
    const histogram = new Uint32Array(256);
    let count = 0;
    for (let i = 0; i < grey.length; i++) {
      grey[i] = Math.round(pixels.data[i * 4] * 0.299 + pixels.data[i * 4 + 1] * 0.587 + pixels.data[i * 4 + 2] * 0.114);
      if (grey[i] < 245) { histogram[grey[i]]++; count++; }
    }
    // Measure the photographed cell background, excluding the added white border.
    let background = 0, accumulated = 0;
    while (background < 244 && accumulated < count / 2) accumulated += histogram[background++];
    const threshold = background * 0.68;
    for (let i = 0; i < grey.length; i++) {
      pixels.data.fill(grey[i] < threshold ? 0 : 255, i * 4, i * 4 + 3);
    }
    context.putImageData(pixels, 0, 0);
    return result;
  }

  function init(onImport) {
    const $ = id => document.getElementById(id);
    const dialog = $('photo-dialog'), preview = $('photo-preview');
    const status = $('photo-status'), progress = $('photo-progress');
    let source = null, crop = null, worker = null, workerFailure = null;
    let busy = false, generation = 0, dragStart = null;
    const format = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

    function setBusy(value) {
      busy = value;
      for (const id of ['recognize-photo', 'rotate-photo', 'reset-crop']) $(id).disabled = value;
      progress.hidden = !value;
      dialog.setAttribute('aria-busy', String(value));
    }
    function draw() {
      preview.width = source.width; preview.height = source.height;
      const context = preview.getContext('2d');
      context.drawImage(source, 0, 0);
      context.fillStyle = '#10251e99';
      context.beginPath();
      context.rect(0, 0, source.width, source.height);
      context.rect(crop.x, crop.y, crop.width, crop.height);
      context.fill('evenodd');
      context.strokeStyle = '#d8e6ab';
      context.lineWidth = Math.max(source.width / 250, 2);
      context.strokeRect(crop.x, crop.y, crop.width, crop.height);
    }
    function apply(row) {
      onImport(row);
      $('photo-summary').textContent = 'Übernommen: Büro ' + row.officeInput + ' h · HO ' + row.homeInput + ' h · Quote '
        + format.format(row.ratio) + ' %' + (row.freeLeave === null ? '' : ' · ' + format.format(row.freeLeave) + ' freie Urlaubstage') + '. Bitte die Werte kurz prüfen.';
      dialog.close();
      $('home-result').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    async function recognize() {
      if (busy || !source) return;
      const run = generation;
      setBusy(true);
      $('photo-rows').replaceChildren();
      $('photo-rows').hidden = true;
      progress.removeAttribute('value');
      status.textContent = 'Fotoerkennung wird geladen. Beim ersten Mal kann das etwas dauern.';
      try {
        await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js');
        if (run !== generation) return;
        if (!worker) {
          let rejectWorker, accepting = true;
          const failure = new Promise((resolve, reject) => { rejectWorker = reject; });
          failure.catch(() => {});
          const starting = window.Tesseract.createWorker('eng', 1, {
            workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js',
            corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',
            logger: message => {
              if (run !== generation) return;
              if (message.status === 'recognizing text') {
                progress.value = message.progress;
                status.textContent = 'Tabellenwerte werden gelesen … ' + Math.round(message.progress * 100) + ' %';
              }
            },
            errorHandler: () => rejectWorker(new Error('Die Fotoerkennung ist fehlgeschlagen. Bitte prüfe die Verbindung und versuche es erneut.')),
          });
          starting.then(created => { if (!accepting || run !== generation) created.terminate(); }).catch(() => {});
          let created;
          try {
            created = await limited(Promise.race([starting, failure]), 'Die Fotoerkennung konnte nicht gestartet werden. Bitte prüfe die Verbindung und versuche es erneut.');
          } catch (error) { accepting = false; throw error; }
          if (run !== generation) return;
          worker = created;
          workerFailure = failure;
        }
        const image = cropCanvas(source, crop);
        const activeWorker = worker, activeFailure = workerFailure;
        const candidates = new Map();
        const passes = [
          { mode: '11', enhanced: false },
          { mode: '6', enhanced: false },
          { mode: '11', enhanced: true },
          { mode: '6', enhanced: true },
        ];
        let rows = [];
        for (const pass of passes) {
          if (run !== generation) return;
          await activeWorker.setParameters({ tessedit_pageseg_mode: pass.mode, preserve_interword_spaces: '1' });
          const input = pass.enhanced ? enhance(cropCanvas(source, crop, true)) : image;
          const { data } = await limited(Promise.race([activeWorker.recognize(input, {}, { text: true, tsv: true }), activeFailure]),
            'Die Erkennung dauert zu lange. Bitte den Ausschnitt enger auf die Zahlenzeile begrenzen und erneut versuchen.');
          if (run !== generation) return;
          const found = TagwerkPhotoParser.tableRows(data);
          for (const row of found) {
            const key = [row.office, row.home, row.freeLeave].join('/');
            if (!candidates.has(key) || candidates.get(key).confidence < row.confidence) candidates.set(key, row);
          }
          rows = [...candidates.values()];
          if (found.length && found.every(row => row.confidence >= 65)) break;
        }
        if (!rows.length) {
          status.textContent = 'Keine passende Zahlenzeile erkannt. Bitte den Ausschnitt auf die Tabellenzeile begrenzen oder das Foto drehen und erneut erkennen. Büro, HO und Quote müssen vollständig lesbar sein.';
          return;
        }
        const totals = rows.filter(row => row.totalRow);
        const choices = totals.length === 1 ? totals : rows;
        if (choices.length === 1 && choices[0].confidence >= 65) { apply(choices[0]); return; }
        status.textContent = choices.length === 1 ? 'Bitte die erkannten Werte prüfen und übernehmen.' : 'Welche Tabellenzeile soll übernommen werden?';
        for (const row of choices) {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'photo-row';
          button.textContent = 'Büro ' + row.officeInput + ' h · HO ' + row.homeInput + ' h · ' + format.format(row.ratio) + ' %'
            + (row.freeLeave === null ? '' : ' · ' + format.format(row.freeLeave) + ' freie Urlaubstage');
          button.addEventListener('click', () => apply(row));
          $('photo-rows').append(button);
        }
        $('photo-rows').hidden = false;
      } catch (error) {
        if (run === generation) {
          status.textContent = error.message || 'Die Fotoerkennung ist fehlgeschlagen. Bitte erneut versuchen.';
          if (worker) worker.terminate();
          worker = null; workerFailure = null;
        }
      } finally { if (run === generation) setBusy(false); }
    }

    async function openPhoto(event) {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (file.size > 35 * 1024 * 1024) {
        $('photo-summary').textContent = 'Bitte ein Foto mit höchstens 35 MB auswählen.';
        return;
      }
      const run = ++generation;
      if (worker) worker.terminate();
      worker = null; workerFailure = null;
      dialog.showModal();
      setBusy(true);
      preview.hidden = true;
      $('photo-rows').hidden = true;
      status.textContent = 'Foto wird auf deinem Gerät geöffnet …';
      progress.removeAttribute('value');
      try {
        const loaded = await imageCanvas(file);
        if (run !== generation) return;
        source = loaded;
        let cell = greenCell(source);
        if (cell && cell.height > cell.width * 1.4) { source = rotate(source, 90); cell = greenCell(source); }
        if (cell && cell.width > cell.height * 1.4 && Math.abs(cell.slope) > 0.003 && Math.abs(cell.slope) < 0.25) {
          source = rotate(source, -Math.atan(cell.slope) * 180 / Math.PI);
          cell = greenCell(source);
        }
        crop = cell && cell.width > cell.height * 1.4 ? rowCrop(source, cell)
          : { x: 0, y: 0, width: source.width, height: source.height };
        preview.hidden = false;
        draw();
        setBusy(false);
        await recognize();
      } catch (error) {
        if (run === generation) { status.textContent = error.message; setBusy(false); $('recognize-photo').disabled = true; }
      }
    }
    $('take-photo').addEventListener('click', () => $('camera-input').click());
    $('choose-photo').addEventListener('click', () => $('photo-input').click());
    for (const id of ['camera-input', 'photo-input']) $(id).addEventListener('change', openPhoto);
    $('recognize-photo').addEventListener('click', recognize);
    $('rotate-photo').addEventListener('click', () => {
      if (!source || busy) return;
      source = rotate(source, 90);
      const cell = greenCell(source);
      crop = cell && cell.width > cell.height * 1.4 ? rowCrop(source, cell) : { x: 0, y: 0, width: source.width, height: source.height };
      draw();
    });
    $('reset-crop').addEventListener('click', () => {
      if (!source || busy) return;
      crop = { x: 0, y: 0, width: source.width, height: source.height }; draw();
    });
    function point(event) {
      const bounds = preview.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(source.width, (event.clientX - bounds.left) * source.width / bounds.width)),
        y: Math.max(0, Math.min(source.height, (event.clientY - bounds.top) * source.height / bounds.height)),
      };
    }
    preview.addEventListener('pointerdown', event => {
      if (busy || !source) return;
      dragStart = point(event); preview.setPointerCapture(event.pointerId);
    });
    preview.addEventListener('pointermove', event => {
      if (!dragStart) return;
      const end = point(event);
      const selection = { x: Math.min(dragStart.x, end.x), y: Math.min(dragStart.y, end.y), width: Math.abs(end.x - dragStart.x), height: Math.abs(end.y - dragStart.y) };
      if (selection.width > 20 && selection.height > 15) { crop = selection; draw(); }
    });
    preview.addEventListener('pointerup', () => { dragStart = null; });
    preview.addEventListener('pointercancel', () => { dragStart = null; });
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      generation++;
      if (worker) worker.terminate();
      worker = null; workerFailure = null; source = null; crop = null; dragStart = null;
      preview.width = 1; preview.height = 1;
      setBusy(false);
    });
  }

  return { init };
})();
