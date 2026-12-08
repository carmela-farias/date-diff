(() => {
  "use strict";

  const lang = document.documentElement.lang.toLowerCase().startsWith("es") ? "es" : "en";

  const T = {
    en: {
      day: ["day", "days"],
      week: ["week", "weeks"],
      month: ["month", "months"],
      year: ["year", "years"],
      hour: ["hour", "hours"],
      empty: "Pick both dates to see the result.",
      reversed: "The end date is before the start date, so this is the difference counting backwards.",
      inclusive: "End date included.",
      exclusive: "End date not included.",
      copy: "Copy result",
      copied: "Copied!",
      summary: (a, b, days) => `From ${a} to ${b}: ${days}`,
    },
    es: {
      day: ["día", "días"],
      week: ["semana", "semanas"],
      month: ["mes", "meses"],
      year: ["año", "años"],
      hour: ["hora", "horas"],
      empty: "Elegí las dos fechas para ver el resultado.",
      reversed: "La fecha final es anterior a la inicial, así que es la diferencia contando hacia atrás.",
      inclusive: "Incluye el día final.",
      exclusive: "No incluye el día final.",
      copy: "Copiar resultado",
      copied: "¡Copiado!",
      summary: (a, b, days) => `Del ${a} al ${b}: ${days}`,
    },
  }[lang];

  const DAY_MS = 864e5;
  const nf = new Intl.NumberFormat(lang);
  const nf2 = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const df = new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" });
  const dfShort = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  // Big result: highlighted number + smaller unit.
  function setBig(node, number, unit) {
    const n = document.createElement("span");
    n.className = "num";
    n.textContent = number;
    const u = document.createElement("span");
    u.className = "unit";
    u.textContent = unit;
    node.replaceChildren(n, " ", u);
  }

  const $ = (id) => document.getElementById(id);
  const el = {
    start: $("start"),
    end: $("end"),
    inclusive: $("inclusive"),
    swap: $("swap"),
    days: $("r-days"),
    note: $("r-note"),
    weeks: $("r-weeks"),
    months: $("r-months"),
    ymd: $("r-ymd"),
    business: $("r-business"),
    hours: $("r-hours"),
    years: $("r-years"),
    copy: $("copy"),
  };

  const plural = (n, [one, many]) => `${nf.format(n)} ${Math.abs(n) === 1 ? one : many}`;
  const join = (parts) => parts.filter(Boolean).join(", ");

  // Parse "YYYY-MM-DD" as a UTC day so time zones and DST never shift the count.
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

  // Add whole months, clamping to the last day of the month (Jan 31 + 1 month = Feb 28/29).
  function addMonths(t, n) {
    const D = new Date(t);
    const total = D.getUTCMonth() + n;
    const y = D.getUTCFullYear() + Math.floor(total / 12);
    const m = ((total % 12) + 12) % 12;
    return Date.UTC(y, m, Math.min(D.getUTCDate(), daysInMonth(y, m)));
  }

  // Calendar difference (a <= b): whole years, months and remaining days.
  function calendarDiff(a, b) {
    const A = new Date(a), B = new Date(b);
    let months = (B.getUTCFullYear() - A.getUTCFullYear()) * 12 + (B.getUTCMonth() - A.getUTCMonth());
    if (addMonths(a, months) > b) months -= 1;
    const d = Math.round((b - addMonths(a, months)) / DAY_MS);
    return { y: Math.floor(months / 12), m: months % 12, d };
  }

  // Monday–Friday count across `n` consecutive days starting at `a`.
  function businessDays(a, n) {
    const startDow = new Date(a).getUTCDay();
    let count = Math.floor(n / 7) * 5;
    for (let i = 0; i < n % 7; i++) {
      const dow = (startDow + i) % 7;
      if (dow !== 0 && dow !== 6) count++;
    }
    return count;
  }

  function compute(startStr, endStr, inclusive) {
    let a = parse(startStr), b = parse(endStr);
    if (a === null || b === null) return null;
    const reversed = b < a;
    if (reversed) [a, b] = [b, a];
    const bEff = inclusive ? b + DAY_MS : b;
    const days = Math.round((bEff - a) / DAY_MS);
    return {
      reversed,
      days,
      weeks: Math.floor(days / 7),
      weekRest: days % 7,
      cal: calendarDiff(a, bEff),
      business: businessDays(a, days),
      hours: days * 24,
      years: days / 365.2425,
    };
  }

  function render() {
    const r = compute(el.start.value, el.end.value, el.inclusive.checked);
    syncURL();

    if (!r) {
      el.days.textContent = "—";
      el.note.textContent = T.empty;
      for (const k of ["weeks", "months", "ymd", "business", "hours", "years"]) el[k].textContent = "—";
      el.copy.disabled = true;
      return;
    }

    const sign = r.reversed ? -1 : 1;
    setBig(el.days, nf.format(sign * r.days), r.days === 1 ? T.day[0] : T.day[1]);
    const a = parse(el.start.value), b = parse(el.end.value);
    const range = `${dfShort.format(Math.min(a, b))} → ${dfShort.format(Math.max(a, b))}`;
    el.note.textContent = [range + " · " + (el.inclusive.checked ? T.inclusive : T.exclusive), r.reversed ? T.reversed : ""]
      .filter(Boolean)
      .join(" ");
    el.weeks.textContent = join([plural(r.weeks, T.week), r.weekRest ? plural(r.weekRest, T.day) : ""]);
    const totalMonths = r.cal.y * 12 + r.cal.m;
    el.months.textContent = join([plural(totalMonths, T.month), r.cal.d ? plural(r.cal.d, T.day) : ""]);
    el.ymd.textContent = join([
      r.cal.y ? plural(r.cal.y, T.year) : "",
      r.cal.m ? plural(r.cal.m, T.month) : "",
      r.cal.d || (!r.cal.y && !r.cal.m) ? plural(r.cal.d, T.day) : "",
    ]);
    el.business.textContent = plural(r.business, T.day);
    el.hours.textContent = plural(r.hours, T.hour);
    el.years.textContent = `${nf2.format(r.years)} ${T.year[1]}`;
    el.copy.disabled = false;
  }

  // Shareable URL: ?start=YYYY-MM-DD&end=YYYY-MM-DD&inclusive=1
  function syncURL() {
    const p = new URLSearchParams();
    if (el.start.value) p.set("start", el.start.value);
    if (el.end.value) p.set("end", el.end.value);
    if (el.inclusive.checked) p.set("inclusive", "1");
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  }

  function init() {
    const p = new URLSearchParams(location.search);
    const today = todayUTC();
    const yearEnd = Date.UTC(new Date(today).getUTCFullYear(), 11, 31);
    el.start.value = parse(p.get("start")) !== null ? p.get("start") : toISO(today);
    el.end.value = parse(p.get("end")) !== null ? p.get("end") : toISO(yearEnd === today ? today + 365 * DAY_MS : yearEnd);
    el.inclusive.checked = p.get("inclusive") === "1";

    for (const input of [el.start, el.end, el.inclusive]) {
      input.addEventListener("input", render);
      input.addEventListener("change", render);
    }

    document.querySelectorAll("[data-today]").forEach((btn) =>
      btn.addEventListener("click", () => {
        $(btn.dataset.today).value = toISO(todayUTC());
        render();
      })
    );

    el.swap.addEventListener("click", () => {
      [el.start.value, el.end.value] = [el.end.value, el.start.value];
      render();
    });

    el.copy.addEventListener("click", async () => {
      const a = parse(el.start.value), b = parse(el.end.value);
      if (a === null || b === null) return;
      const text = `${T.summary(df.format(a), df.format(b), el.days.textContent)}\n${location.href}`;
      try {
        await navigator.clipboard.writeText(text);
        el.copy.textContent = T.copied;
        setTimeout(() => (el.copy.textContent = T.copy), 2000);
      } catch {
        /* clipboard blocked: leave the button as is */
      }
    });

    render();
  }

  if (typeof window !== "undefined" && document.getElementById("start")) init();
  if (typeof module !== "undefined") module.exports = { compute };
})();
