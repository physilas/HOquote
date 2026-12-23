const TagwerkPhotoParser = (() => {
  'use strict';

  function decimal(text) {
    let value = text.trim().replace(/\s|%/g, '');
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(value)) value = value.replace(/\./g, '');
    if (!/^\d+(?:[.,]\d+)?$/.test(value)) return NaN;
    return Number(value.replace(',', '.'));
  }

  function hours(text) {
    const time = /^(\d+):([0-5]\d)$/.exec(text.trim());
    return time ? Number(time[1]) + Number(time[2]) / 60 : decimal(text);
  }

  function parseLine(text, confidence = 0) {
    if (/(?:^|\s)[−-]\s*\d/.test(text)) return null;
    const normalized = text.replace(/(?<=\d)[;−-](?=\d{2}\b)/g, ':')
      .replace(/(?<=\d)\s*:\s*(?=\d)/g, ':');
    const tokens = normalized.match(/\d+:\d{2}|\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?/g) || [];
    if (tokens.length < 3 || tokens.length > 7) return null;
    let [officeText, homeText, ratioText] = tokens.slice(-3);
    // The supplied table uses matching duration formats in its two hours columns.
    const timeFormat = officeText.includes(':') || homeText.includes(':');
    if (timeFormat) {
      officeText = officeText.replace(/^(\d+)[.,]([0-5]\d)$/, '$1:$2');
      homeText = homeText.replace(/^(\d+)[.,]([0-5]\d)$/, '$1:$2');
    }
    const office = hours(officeText), home = hours(homeText);
    let ratio = decimal(ratioText);
    // A missing percentage separator is accepted only with one matching interpretation.
    if (ratio > 100 && /^\d{3,5}$/.test(ratioText) && office + home > 0) {
      const expected = 100 * home / (office + home);
      const matches = [ratio / 10, ratio / 100].filter(value => value <= 100 && Math.abs(value - expected) <= 0.15);
      if (matches.length !== 1) return null;
      ratio = matches[0];
    }
    if (![office, home, ratio].every(Number.isFinite) || office > 8784 || home > 8784
      || ratio > 100 || (office + home === 0 ? ratio !== 0 : Math.abs(100 * home / (office + home) - ratio) > 0.6)) return null;
    let freeLeave = null;
    if (tokens.length > 3) {
      const leaveValues = tokens.slice(0, tokens.length === 7 ? 3 : -3).map(decimal);
      if (!leaveValues.every(value => Number.isFinite(value) && value <= 366 && Number.isInteger(value * 2))) return null;
      freeLeave = leaveValues.at(-1);
    }
    return {
      office, home, ratio, freeLeave, confidence,
      officeInput: officeText.includes(':') ? officeText : String(office),
      homeInput: homeText.includes(':') ? homeText : String(home),
      totalRow: /summe|gesamt|total|jahres/i.test(text),
    };
  }

  function tableRows(data) {
    const words = (data.tsv || '').split('\n').slice(1).map(line => {
      const columns = line.split('\t');
      return {
        level: Number(columns[0]), left: Number(columns[6]), top: Number(columns[7]),
        width: Number(columns[8]), height: Number(columns[9]),
        confidence: Number(columns[10]), text: columns.slice(11).join('\t').trim(),
      };
    }).filter(word => word.level === 5 && word.text && word.height > 0);
    const lines = [];
    for (const word of words.sort((a, b) => a.top + a.height / 2 - b.top - b.height / 2)) {
      const middle = word.top + word.height / 2;
      let line = lines.find(row => Math.abs(row.middle - middle) < Math.max(row.height, word.height) * 0.85);
      if (!line) {
        line = { middle, height: word.height, words: [] };
        lines.push(line);
      }
      line.words.push(word);
    }
    const candidates = lines.map(line => {
      const ordered = line.words.sort((a, b) => a.left - b.left);
      return parseLine(ordered.map(word => word.text).join(' '),
        ordered.reduce((sum, word) => sum + word.confidence, 0) / ordered.length);
    });
    if (!candidates.some(Boolean)) {
      candidates.push(...(data.text || '').split('\n').map(line => parseLine(line, data.confidence || 0)));
    }
    const unique = new Map();
    for (const row of candidates.filter(Boolean)) {
      const key = [row.office, row.home, row.freeLeave].join('/');
      if (!unique.has(key) || unique.get(key).confidence < row.confidence) unique.set(key, row);
    }
    return [...unique.values()];
  }

  return { decimal, hours, parseLine, tableRows };
})();

if (typeof module !== 'undefined') module.exports = TagwerkPhotoParser;
