(() => {
  "use strict";

  const lang = document.documentElement.lang.toLowerCase().startsWith("es") ? "es" : "en";

  const T = {
    en: {
      unit: { days: ["day", "days"], weeks: ["week", "weeks"], months: ["month", "months"], years: ["year", "years"] },
      businessUnit: ["business day", "business days"],
      empty: "Pick a date and an amount to see the result.",
      copy: "Copy result",
      copied: "Copied!",
      dayOfYear: (n, total) => `Day ${n} of ${total}`,
      week: (n) => `Week ${n}`,
      between: (n) => `${n} calendar ${Math.abs(n) === 1 ? "day" : "days"}`,
    },
    es: {
      unit: { days: ["día", "días"], weeks: ["semana", "semanas"], months: ["mes", "meses"], years: ["año", "años"] },
      businessUnit: ["día hábil", "días hábiles"],
      empty: "Elegí una fecha y una cantidad para ver el resultado.",
      copy: "Copiar resultado",
      copied: "¡Copiado!",
      dayOfYear: (n, total) => `Día ${n} de ${total}`,
      week: (n) => `Semana ${n}`,
      between: (n) => `${n} ${Math.abs(n) === 1 ? "día corrido" : "días corridos"}`,
    },
  }[lang];

  const DAY_MS = 864e5;
  const nf = new Intl.NumberFormat(lang);
  const dfLong = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeZone: "UTC" });
  const dfShort = new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" });
  const dfWeekday = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" });

  const $ = (id) => document.getElementById(id);
  const el = {
    start: $("start"),
    amount: $("amount"),
    unit: $("unit"),
    business: $("business"),
    date: $("r-date"),
    note: $("r-note"),
    weekday: $("r-weekday"),
    doy: $("r-doy"),
    week: $("r-week"),
    between: $("r-between"),
    copy: $("copy"),
  };

  const opInputs = () => document.querySelectorAll('input[name="op"]');
  const getOp = () => (document.querySelector('input[name="op"]:checked') || {}).value || "add";

  function parse(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return Number.isNaN(t) ? null : t;
  }
  const toISO = (t) => new Date(t).toISOString().slice(0, 10);
  const todayUTC = () => {
    const n = new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  };
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

  // Whole months, clamped to the end of the month (Jan 31 + 1 month = Feb 28/29).
  function addMonths(t, n) {
    const D = new Date(t);
    const total = D.getUTCMonth() + n;
    const y = D.getUTCFullYear() + Math.floor(total / 12);
    const m = ((total % 12) + 12) % 12;
    return Date.UTC(y, m, Math.min(D.getUTCDate(), daysInMonth(y, m)));
  }

  // Step one day at a time, counting only Monday–Friday.
  function addBusinessDays(t, n) {
    const step = n < 0 ? -1 : 1;
    let left = Math.abs(n);
    while (left > 0) {
      t += step * DAY_MS;
      const dow = new Date(t).getUTCDay();
      if (dow !== 0 && dow !== 6) left--;
    }
    return t;
  }

  function isoWeek(t) {
    const d = new Date(t);
    const dow = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dow);
    const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
    return Math.ceil(((d - yearStart) / DAY_MS + 1) / 7);
  }

  function compute(startStr, op, amountStr, unit, business) {
    const start = parse(startStr);
    const n = Number(amountStr);
    if (start === null || amountStr === "" || !Number.isInteger(n) || n < 0 || n > 100000) return null;
    const signed = op === "subtract" ? -n : n;
    let result;
    if (unit === "days") result = business ? addBusinessDays(start, signed) : start + signed * DAY_MS;
    else if (unit === "weeks") result = start + signed * 7 * DAY_MS;
    else if (unit === "months") result = addMonths(start, signed);
    else if (unit === "years") result = addMonths(start, signed * 12);
    else return null;
    if (Number.isNaN(new Date(result).getTime())) return null;
    const R = new Date(result);
    const y = R.getUTCFullYear();
    return {
      start,
      result,
      n,
      weekday: dfWeekday.format(result),
      dayOfYear: Math.round((result - Date.UTC(y, 0, 1)) / DAY_MS) + 1,
      yearDays: isLeap(y) ? 366 : 365,
      week: isoWeek(result),
      between: Math.round((result - start) / DAY_MS),
    };
  }

  function render() {
    const businessAllowed = el.unit.value === "days";
    el.business.disabled = !businessAllowed;
    if (!businessAllowed) el.business.checked = false;

    const r = compute(el.start.value, getOp(), el.amount.value, el.unit.value, el.business.checked);

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      const [n, unit] = btn.dataset.preset.split(" ");
      btn.setAttribute("aria-pressed", String(el.amount.value === n && el.unit.value === unit && !el.business.checked));
    });
    syncURL();

    if (!r) {
      el.date.textContent = "—";
      el.note.textContent = T.empty;
      for (const k of ["weekday", "doy", "week", "between"]) el[k].textContent = "—";
      el.copy.disabled = true;
      return;
    }

    const unitWords = el.business.checked ? T.businessUnit : T.unit[el.unit.value];
    const amountText = `${nf.format(r.n)} ${r.n === 1 ? unitWords[0] : unitWords[1]}`;
    const longDate = dfLong.format(r.result);
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = longDate.charAt(0).toUpperCase() + longDate.slice(1);
    el.date.replaceChildren(num);
    el.note.textContent = `${dfShort.format(r.start)} ${getOp() === "subtract" ? "−" : "+"} ${amountText}`;
    el.weekday.textContent = r.weekday.charAt(0).toUpperCase() + r.weekday.slice(1);
    el.doy.textContent = T.dayOfYear(r.dayOfYear, r.yearDays);
    el.week.textContent = T.week(r.week);
    el.between.textContent = T.between(nf.format(Math.abs(r.between)));
    el.copy.disabled = false;
  }

  // Shareable URL: ?date=YYYY-MM-DD&op=add&n=90&unit=days&business=1
  function syncURL() {
    const p = new URLSearchParams();
    if (el.start.value) p.set("date", el.start.value);
    p.set("op", getOp());
    if (el.amount.value !== "") p.set("n", el.amount.value);
    p.set("unit", el.unit.value);
    if (el.business.checked) p.set("business", "1");
    history.replaceState(null, "", `?${p}`);
  }

  function init() {
    const p = new URLSearchParams(location.search);
    el.start.value = parse(p.get("date")) !== null ? p.get("date") : toISO(todayUTC());
    if (["add", "subtract"].includes(p.get("op"))) opInputs().forEach((i) => (i.checked = i.value === p.get("op")));
    el.amount.value = /^\d+$/.test(p.get("n") || "") ? p.get("n") : "30";
    if (["days", "weeks", "months", "years"].includes(p.get("unit"))) el.unit.value = p.get("unit");
    el.business.checked = p.get("business") === "1";

    for (const input of [el.start, el.amount, el.unit, el.business, ...opInputs()]) {
      input.addEventListener("input", render);
      input.addEventListener("change", render);
    }

    document.querySelectorAll("[data-today]").forEach((btn) =>
      btn.addEventListener("click", () => {
        $(btn.dataset.today).value = toISO(todayUTC());
        render();
      })
    );

    document.querySelectorAll("[data-preset]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const [n, unit] = btn.dataset.preset.split(" ");
        el.amount.value = n;
        el.unit.value = unit;
        render();
      })
    );

    el.copy.addEventListener("click", async () => {
      if (el.copy.disabled) return;
      const text = `${el.note.textContent} = ${el.date.textContent}\n${location.href}`;
      try {
        await navigator.clipboard.writeText(text);
        el.copy.textContent = T.copied;
        setTimeout(() => (el.copy.textContent = T.copy), 2000);
      } catch {
        /* clipboard blocked */
      }
    });

    render();
  }

  if (typeof window !== "undefined" && document.getElementById("amount")) init();
  if (typeof module !== "undefined") module.exports = { compute };
})();
