(() => {
  "use strict";

  const lang = document.documentElement.lang.toLowerCase().startsWith("es") ? "es" : "en";
  const DATA = (typeof window !== "undefined" && window.AR_HOLIDAYS) || { years: [], days: {} };

  const T = {
    en: {
      bday: ["business day", "business days"],
      day: ["day", "days"],
      empty: "Pick the dates to see the result.",
      emptyAdd: "Pick a date and an amount to see the result.",
      bothIncluded: "Start and end date included",
      endExcluded: "Start date included, end date not",
      outside: (y) => `Holidays are only loaded for ${y}. Outside those years only weekends are skipped.`,
      none: "No holidays in this range.",
      skipped: "Holidays skipped",
      inRange: "Holidays on weekdays in this range",
      nonwork: "non-working day",
      copy: "Copy result",
      copied: "Copied!",
    },
    es: {
      bday: ["día hábil", "días hábiles"],
      day: ["día", "días"],
      empty: "Elegí las fechas para ver el resultado.",
      emptyAdd: "Elegí una fecha y una cantidad para ver el resultado.",
      bothIncluded: "Incluye la fecha inicial y la final",
      endExcluded: "Incluye la fecha inicial, no la final",
      outside: (y) => `Los feriados están cargados solo para ${y}. Fuera de esos años solo se saltean fines de semana.`,
      none: "No hay feriados en este rango.",
      skipped: "Feriados salteados",
      inRange: "Feriados en días de semana dentro del rango",
      nonwork: "no laborable",
      copy: "Copiar resultado",
      copied: "¡Copiado!",
    },
  }[lang];

  const DAY_MS = 864e5;
  const nf = new Intl.NumberFormat(lang);
  const dfLong = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeZone: "UTC" });
  const dfShort = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const dfList = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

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
  const isWeekend = (t) => {
    const d = new Date(t).getUTCDay();
    return d === 0 || d === 6;
  };
  const yearOf = (t) => new Date(t).getUTCFullYear();

  // Holiday on day t, or null. Non-working days only count when includeNonwork is on.
  function holiday(t, includeNonwork) {
    const h = DATA.days[toISO(t)];
    if (!h) return null;
    if (h.type === "nonwork" && !includeNonwork) return null;
    return h;
  }

  const isBusiness = (t, nw) => !isWeekend(t) && !holiday(t, nw);

  function countBetween(a, b, inclusive, nw) {
    if (b < a) [a, b] = [b, a];
    const last = inclusive ? b : b - DAY_MS;
    let business = 0, weekend = 0, calendar = 0;
    const hits = [];
    const years = new Set();
    for (let t = a; t <= last; t += DAY_MS) {
      calendar++;
      years.add(yearOf(t));
      if (isWeekend(t)) { weekend++; continue; }
      const h = holiday(t, nw);
      if (h) hits.push([t, h]);
      else business++;
    }
    return { business, weekend, calendar, hits, years };
  }

  // Move n business days forward (or back) from a. The start date itself is not counted.
  function addBusiness(a, n, nw) {
    const step = n < 0 ? -1 : 1;
    let left = Math.abs(n), t = a;
    const skipped = [];
    const years = new Set([yearOf(a)]);
    while (left > 0) {
      t += step * DAY_MS;
      years.add(yearOf(t));
      if (isWeekend(t)) continue;
      const h = holiday(t, nw);
      if (h) { skipped.push([t, h]); continue; }
      left--;
    }
    return { result: t, skipped, calendar: Math.round((t - a) / DAY_MS), years };
  }

  const missingYears = (years) => [...years].filter((y) => !DATA.years.includes(y));

  // ---------------------------------------------------------------- DOM

  const $ = (id) => document.getElementById(id);
  const el = {
    countPane: $("pane-count"),
    addPane: $("pane-add"),
    start: $("start"),
    end: $("end"),
    inclusive: $("inclusive"),
    swap: $("swap"),
    from: $("from"),
    amount: $("amount"),
    nonwork: $("nonwork"),
    main: $("r-main"),
    note: $("r-note"),
    k1: $("r-k1"), v1: $("r-v1"),
    k2: $("r-k2"), v2: $("r-v2"),
    k3: $("r-k3"), v3: $("r-v3"),
    k4: $("r-k4"), v4: $("r-v4"),
    listTitle: $("r-list-title"),
    list: $("r-list"),
    warn: $("r-warn"),
    copy: $("copy"),
  };
  let labels = { count: [], add: [] };

  const radioValue = (name) => (document.querySelector(`input[name="${name}"]:checked`) || {}).value;
  const setRadio = (name, value) =>
    document.querySelectorAll(`input[name="${name}"]`).forEach((i) => (i.checked = i.value === value));
  const plural = (n, [one, many]) => `${nf.format(n)} ${Math.abs(n) === 1 ? one : many}`;

  function setBig(number, unit) {
    const n = document.createElement("span");
    n.className = "num";
    n.textContent = number;
    if (unit === undefined) return el.main.replaceChildren(n);
    const u = document.createElement("span");
    u.className = "unit";
    u.textContent = unit;
    el.main.replaceChildren(n, " ", u);
  }

  function setRows(rows) {
    rows.forEach(([k, v], i) => {
      el[`k${i + 1}`].textContent = k;
      el[`v${i + 1}`].textContent = v;
    });
  }

  function setList(title, items) {
    el.listTitle.textContent = title;
    el.list.replaceChildren(
      ...(items.length
        ? items.map(([t, h]) => {
            const li = document.createElement("li");
            const d = document.createElement("span");
            d.className = "h-date";
            d.textContent = dfList.format(t);
            const name = document.createElement("span");
            name.textContent = h[lang] + (h.type === "nonwork" && !/laborable|non-working/i.test(h[lang]) ? ` (${T.nonwork})` : "");
            li.append(d, name);
            return li;
          })
        : [Object.assign(document.createElement("li"), { className: "h-none", textContent: T.none })])
    );
  }

  function setWarn(years) {
    const missing = missingYears(years);
    el.warn.hidden = missing.length === 0;
    if (missing.length) el.warn.textContent = T.outside(DATA.years.join(lang === "es" ? " y " : " and "));
  }

  function clearResult(msg) {
    setBig("—");
    el.note.textContent = msg;
    setRows(labels[radioValue("mode")].map((k) => [k, "—"]));
    el.listTitle.textContent = "";
    el.list.replaceChildren();
    el.warn.hidden = true;
    el.copy.disabled = true;
  }

  function render() {
    const mode = radioValue("mode") || "count";
    el.countPane.hidden = mode !== "count";
    el.addPane.hidden = mode !== "add";
    el.main.classList.toggle("result-date", mode === "add");
    const nw = el.nonwork.checked;
    syncURL(mode);

    if (mode === "count") {
      const a = parse(el.start.value), b = parse(el.end.value);
      if (a === null || b === null) return clearResult(T.empty);
      const r = countBetween(a, b, el.inclusive.checked, nw);
      setBig(nf.format(r.business), r.business === 1 ? T.bday[0] : T.bday[1]);
      el.note.textContent = `${dfShort.format(Math.min(a, b))} → ${dfShort.format(Math.max(a, b))} · ${el.inclusive.checked ? T.bothIncluded : T.endExcluded}`;
      const [l1, l2, l3, l4] = labels.count;
      setRows([[l1, plural(r.calendar, T.day)], [l2, plural(r.weekend, T.day)], [l3, plural(r.hits.length, T.day)], [l4, nf.format(Math.round((r.business / Math.max(r.calendar, 1)) * 100)) + "%"]]);
      setList(T.inRange, r.hits);
      setWarn(r.years);
    } else {
      const a = parse(el.from.value);
      const n = Number(el.amount.value);
      if (a === null || el.amount.value === "" || !Number.isInteger(n) || n < 0 || n > 5000) return clearResult(T.emptyAdd);
      const signed = radioValue("op") === "subtract" ? -n : n;
      const r = addBusiness(a, signed, nw);
      const long = dfLong.format(r.result);
      setBig(long.charAt(0).toUpperCase() + long.slice(1));
      el.note.textContent = `${dfShort.format(a)} ${signed < 0 ? "−" : "+"} ${plural(n, T.bday)}`;
      const [l1, l2, l3, l4] = labels.add;
      const weekendsSkipped = Math.abs(r.calendar) - n - r.skipped.length;
      setRows([[l1, plural(Math.abs(r.calendar), T.day)], [l2, plural(weekendsSkipped, T.day)], [l3, plural(r.skipped.length, T.day)], [l4, dfShort.format(r.result)]]);
      setList(T.skipped, r.skipped);
      setWarn(r.years);
    }
    el.copy.disabled = false;
  }

  // ?mode=count&start=&end=&inclusive=0&nonwork=0  |  ?mode=add&date=&op=add&n=10
  function syncURL(mode) {
    const p = new URLSearchParams();
    p.set("mode", mode);
    if (mode === "count") {
      if (el.start.value) p.set("start", el.start.value);
      if (el.end.value) p.set("end", el.end.value);
      if (!el.inclusive.checked) p.set("inclusive", "0");
    } else {
      if (el.from.value) p.set("date", el.from.value);
      p.set("op", radioValue("op") || "add");
      if (el.amount.value !== "") p.set("n", el.amount.value);
    }
    if (!el.nonwork.checked) p.set("nonwork", "0");
    history.replaceState(null, "", `?${p}`);
  }

  function init() {
    labels = JSON.parse($("labels").textContent);
    const p = new URLSearchParams(location.search);
    const today = toISO(todayUTC());
    setRadio("mode", p.get("mode") === "add" ? "add" : "count");
    el.start.value = parse(p.get("start")) !== null ? p.get("start") : today;
    el.end.value = parse(p.get("end")) !== null ? p.get("end") : toISO(todayUTC() + 30 * DAY_MS);
    el.inclusive.checked = p.get("inclusive") !== "0";
    el.from.value = parse(p.get("date")) !== null ? p.get("date") : today;
    setRadio("op", p.get("op") === "subtract" ? "subtract" : "add");
    el.amount.value = /^\d+$/.test(p.get("n") || "") ? p.get("n") : "10";
    el.nonwork.checked = p.get("nonwork") !== "0";

    document.querySelectorAll("input, select").forEach((i) => {
      i.addEventListener("input", render);
      i.addEventListener("change", render);
    });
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
      if (el.copy.disabled) return;
      try {
        await navigator.clipboard.writeText(`${el.note.textContent}: ${el.main.textContent}\n${location.href}`);
        el.copy.textContent = T.copied;
        setTimeout(() => (el.copy.textContent = T.copy), 2000);
      } catch {
        /* clipboard blocked */
      }
    });
    render();
  }

  if (typeof window !== "undefined" && document.getElementById("pane-count")) init();
  if (typeof module !== "undefined") module.exports = { countBetween, addBusiness, _setData: (d) => Object.assign(DATA, d) };
})();
