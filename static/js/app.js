/* SprinterFlow — односторінковий веб-інтерфейс (маршрутизація через location.hash). */
(() => {
  // ------------------------------------------------------------------ утиліти
  const $ = (sel, root = document) => root.querySelector(sel);
  const view = $("#view");

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (v) => (Number(v) < 0 ? "−$" : "$") + Math.abs(Number(v)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money0 = (v) => (Number(v) < 0 ? "−$" : "$") + Math.abs(Math.round(Number(v))).toLocaleString("en-US");
  const num = (v) => Number(v).toLocaleString("uk-UA");
  const dt = (v) => v ? new Date(v).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";
  const isoDate = (d) => d.toISOString().slice(0, 10);
  const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const ROLE = { admin: "Адміністратор", dispatcher: "Диспетчер", driver: "Водій" };
  const TRIP = {
    booked: ["Заброньовано", "info"], dispatched: ["Відправлено водію", "info"], at_pickup: ["На завантаженні", "warn"],
    loaded: ["Завантажено", "warn"], in_transit: ["В дорозі", "warn"], delivered: ["Доставлено", "ok"],
    pod_received: ["POD отримано", "ok"], closed: ["Закрито", "muted"], cancelled: ["Скасовано", "bad"],
  };
  const FLOW = ["booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received", "closed"];
  const LOAD = { new: ["Новий", "info"], booked: ["Заброньовано", "ok"], cancelled: ["Скасовано", "bad"], expired: ["Прострочено", "muted"] };
  const DRIVER = { available: ["Вільний", "ok"], on_trip: ["У рейсі", "warn"], off_duty: ["Не працює", "muted"] };
  const DOCS = { rate_con: "Rate Confirmation", bol: "BOL (накладна)", pod: "POD (підтвердження доставки)", photo: "Фото вантажу", invoice: "Рахунок" };

  const badge = (map, key) => { const [t, c] = map[key] || [key, "muted"]; return `<span class="badge badge--${c}">${esc(t)}</span>`; };
  const marginBadge = (p) => { const v = Number(p); return `<span class="badge badge--${v >= 20 ? "ok" : v >= 10 ? "warn" : "bad"}">${v.toFixed(1)}%</span>`; };

  function toast(msg, bad = false) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = "toast" + (bad ? " toast--bad" : "");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.add("hidden"), 3500);
  }

  function setPage(title, actions = "") {
    $("#page-title").textContent = title;
    $("#page-actions").innerHTML = actions;
    document.title = title + " — SprinterFlow";
  }

  function table(columns, rows, { onRow, empty = "Записів немає" } = {}) {
    if (!rows.length) return `<div class="empty">${esc(empty)}</div>`;
    const head = columns.map((c) => `<th class="${c.num ? "num" : ""}">${esc(c.title)}</th>`).join("");
    const body = rows.map((r, i) => `<tr class="${onRow ? "clickable" : ""} ${r.__dim ? "dim" : ""}" data-i="${i}">${columns
      .map((c) => `<td class="${c.num ? "num" : ""}">${c.render(r)}</td>`).join("")}</tr>`).join("");
    return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function bindRows(container, rows, onRow) {
    container.querySelectorAll("tbody tr.clickable").forEach((tr) =>
      tr.addEventListener("click", () => onRow(rows[Number(tr.dataset.i)])));
  }

  // модальне вікно з формою; onSubmit отримує об'єкт полів
  function openForm(title, html, onSubmit) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = `<form class="form" id="modal-form">${html}
      <p class="error hidden" id="form-error"></p>
      <div class="form__actions"><button type="button" class="btn" data-close>Скасувати</button>
      <button class="btn btn--primary" type="submit">Зберегти</button></div></form>`;
    $("#modal").classList.remove("hidden");
    const form = $("#modal-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = {};
      new FormData(form).forEach((v, k) => { data[k] = v === "" ? null : v; });
      form.querySelectorAll("input[type=checkbox]").forEach((c) => { data[c.name] = c.checked; });
      try {
        await onSubmit(data, form);
        closeModal();
      } catch (err) {
        const el = $("#form-error");
        el.textContent = err.message;
        el.classList.remove("hidden");
      }
    });
  }
  function closeModal() { $("#modal").classList.add("hidden"); }
  document.addEventListener("click", (e) => { if (e.target.matches("[data-close]") || e.target.id === "modal") closeModal(); });

  const field = (name, label, attrs = "", value = "") =>
    `<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
  const select = (name, label, options, selected) =>
    `<label>${esc(label)}<select name="${name}">${options.map(([v, t]) =>
      `<option value="${esc(v)}" ${String(v) === String(selected) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;

  // кешовані довідники
  const cache = {};
  async function ref(name, path) {
    if (!cache[name]) cache[name] = await Api.get(path);
    return cache[name];
  }
  const resetCache = (...names) => names.forEach((n) => delete cache[n]);

  // ------------------------------------------------------------------ сторінки
  async function dashboard() {
    setPage("Головна");
    const [d, trips, loads] = await Promise.all([
      Api.get("/api/reports/dashboard"), Api.get("/api/trips?active=true"), Api.get("/api/loads?status=new"),
    ]);
    const w = d.week;
    view.innerHTML = `
      <div class="grid grid--4">
        <div class="kpi"><div class="kpi__label">Нові вантажі</div><div class="kpi__value">${d.open_loads}</div><div class="kpi__note">чекають на водія</div></div>
        <div class="kpi"><div class="kpi__label">Активні рейси</div><div class="kpi__value">${d.active_trips}</div><div class="kpi__note">${d.awaiting_pod} чекають на POD</div></div>
        <div class="kpi"><div class="kpi__label">Водії</div><div class="kpi__value">${d.drivers.available} / ${d.drivers.available + d.drivers.on_trip + d.drivers.off_duty}</div><div class="kpi__note">вільні / усього</div></div>
        <div class="kpi"><div class="kpi__label">Маржа за 7 днів</div><div class="kpi__value">${money0(w.margin)}</div><div class="kpi__note">${w.trips} рейсів · ${w.margin_percent}%</div></div>
      </div>
      <div class="grid grid--2">
        <section class="panel panel--flush"><div class="panel__head"><h2>Активні рейси</h2><a href="#/trips">Усі рейси →</a></div><div id="d-trips"></div></section>
        <section class="panel panel--flush"><div class="panel__head"><h2>Нові вантажі</h2><a href="#/loads">Усі вантажі →</a></div><div id="d-loads"></div></section>
      </div>`;
    $("#d-trips").innerHTML = table([
      { title: "Рейс", render: (t) => `№${t.id}` },
      { title: "Маршрут", render: (t) => `${esc(t.load.pickup_city.label)} → ${esc(t.load.delivery_city.label)}` },
      { title: "Водій", render: (t) => esc(t.driver.full_name) },
      { title: "Статус", render: (t) => badge(TRIP, t.status) },
    ], trips, { onRow: true, empty: "Активних рейсів немає" });
    bindRows($("#d-trips"), trips, (t) => (location.hash = `#/trips/${t.id}`));
    $("#d-loads").innerHTML = table([
      { title: "Маршрут", render: (l) => `${esc(l.pickup_city.label)} → ${esc(l.delivery_city.label)}` },
      { title: "Завантаження", render: (l) => dt(l.pickup_at) },
      { title: "Ставка", num: true, render: (l) => money0(l.broker_rate) },
    ], loads, { onRow: true, empty: "Нових вантажів немає" });
    bindRows($("#d-loads"), loads, (l) => (location.hash = `#/loads/${l.id}`));
  }

  // ---------- вантажі
  async function loadsPage() {
    setPage("Вантажі", `<button class="btn btn--primary" id="new-load">+ Новий вантаж</button>`);
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    const status = params.get("status") ?? "new";
    view.innerHTML = `
      <div class="filters">
        ${select("f-status", "Статус", [["", "Усі"], ["new", "Нові"], ["booked", "Заброньовані"], ["cancelled", "Скасовані"]], status)}
        ${field("f-q", "Пошук", 'placeholder="номер вантажу або брокер"', params.get("q") || "")}
        <button class="btn" id="f-apply">Застосувати</button>
      </div>
      <section class="panel panel--flush" id="loads-table"></section>`;
    $("#f-apply").onclick = () => {
      const p = new URLSearchParams({ status: $("[name=f-status]").value, q: $("[name=f-q]").value });
      location.hash = "#/loads?" + p;
    };
    $("#new-load").onclick = () => loadForm();
    const q = new URLSearchParams({ q: params.get("q") || "" });
    if (status) q.set("status", status);
    const rows = await Api.get("/api/loads?" + q);
    $("#loads-table").innerHTML = table([
      { title: "Номер", render: (l) => `<b>${esc(l.reference)}</b><div class="muted small">${esc(l.source)}</div>` },
      { title: "Брокер", render: (l) => esc(l.broker.name) },
      { title: "Маршрут", render: (l) => `${esc(l.pickup_city.label)} → ${esc(l.delivery_city.label)}` },
      { title: "Завантаження", render: (l) => dt(l.pickup_at) },
      { title: "Милі", num: true, render: (l) => num(l.loaded_miles) },
      { title: "Вага, lb", num: true, render: (l) => num(l.weight_lb) },
      { title: "Ставка", num: true, render: (l) => money0(l.broker_rate) },
      { title: "$/миля", num: true, render: (l) => (l.broker_rate / l.loaded_miles).toFixed(2) },
      { title: "Статус", render: (l) => badge(LOAD, l.status) },
    ], rows, { onRow: true, empty: "Вантажів за цими умовами немає" });
    bindRows($("#loads-table"), rows, (l) => (location.hash = `#/loads/${l.id}`));
  }

  async function loadForm(load) {
    const [brokers, cities] = await Promise.all([ref("brokers", "/api/brokers"), ref("cities", "/api/cities")]);
    const cityOpts = cities.map((c) => [c.id, c.label]);
    const now = new Date(Date.now() + 4 * 3600e3);
    const v = load || {};
    openForm(load ? `Вантаж ${load.reference}` : "Новий вантаж", `
      <div class="form__row">
        ${field("reference", "Номер у брокера", "required", v.reference)}
        ${select("broker_id", "Брокер", brokers.map((b) => [b.id, `${b.name} (${b.mc_number})`]), v.broker?.id)}
        ${select("source", "Джерело", [["DAT", "DAT"], ["Truckstop", "Truckstop"], ["email", "Email"], ["phone", "Телефон"]], v.source)}
      </div>
      <div class="form__row">
        ${select("pickup_city_id", "Звідки", cityOpts, v.pickup_city?.id)}
        ${field("pickup_at", "Час завантаження", 'type="datetime-local" required', v.pickup_at ? v.pickup_at.slice(0, 16) : toLocalInput(now))}
        ${select("delivery_city_id", "Куди", cityOpts, v.delivery_city?.id ?? cityOpts[1][0])}
        ${field("delivery_at", "Час доставки", 'type="datetime-local" required', v.delivery_at ? v.delivery_at.slice(0, 16) : toLocalInput(new Date(now.getTime() + 14 * 3600e3)))}
      </div>
      <div class="form__row">
        ${field("broker_rate", "Ставка брокера, $", 'type="number" step="5" min="1" required', v.broker_rate)}
        ${field("loaded_miles", "Пробіг, милі (порожньо = авто)", 'type="number" min="1"', v.loaded_miles)}
        ${field("weight_lb", "Вага, lb", 'type="number" min="1" required', v.weight_lb ?? 800)}
        ${field("pieces", "Місць", 'type="number" min="1"', v.pieces ?? 1)}
      </div>
      <div class="form__row">
        ${field("length_in", "Довжина, in", 'type="number" min="1"', v.length_in ?? 48)}
        ${field("width_in", "Ширина, in", 'type="number" min="1"', v.width_in ?? 40)}
        ${field("height_in", "Висота, in", 'type="number" min="1"', v.height_in ?? 48)}
      </div>
      <label>Примітки<textarea name="notes" rows="2">${esc(v.notes)}</textarea></label>`,
    async (data) => {
      const saved = load ? await Api.put(`/api/loads/${load.id}`, data) : await Api.post("/api/loads", data);
      toast(load ? "Вантаж оновлено" : "Вантаж додано");
      location.hash = `#/loads/${saved.id}`;
      if (load) route();
    });
  }

  async function loadDetail(id) {
    const load = await Api.get(`/api/loads/${id}`);
    const actions = load.status === "new"
      ? `<div class="actions"><button class="btn" id="edit-load">Редагувати</button><button class="btn btn--danger" id="cancel-load">Скасувати вантаж</button></div>`
      : load.trip_id ? `<a class="btn" href="#/trips/${load.trip_id}">Відкрити рейс №${load.trip_id}</a>` : "";
    setPage(`Вантаж ${load.reference}`, actions);
    view.innerHTML = `
      <div class="grid grid--2">
        <section class="panel"><h2>Інформація про вантаж</h2><dl class="facts">
          <dt>Статус</dt><dd>${badge(LOAD, load.status)}</dd>
          <dt>Брокер</dt><dd>${esc(load.broker.name)} · ${esc(load.broker.mc_number)}</dd>
          <dt>Маршрут</dt><dd>${esc(load.pickup_city.label)} → ${esc(load.delivery_city.label)}</dd>
          <dt>Завантаження</dt><dd>${dt(load.pickup_at)}</dd>
          <dt>Доставка</dt><dd>${dt(load.delivery_at)}</dd>
          <dt>Вантаж</dt><dd>${num(load.weight_lb)} lb · ${load.pieces} місць · ${load.length_in}×${load.width_in}×${load.height_in} in</dd>
          <dt>Примітки</dt><dd>${esc(load.notes || "—")}</dd></dl></section>
        <section class="panel"><h2>Економіка</h2><dl class="facts">
          <dt>Ставка брокера</dt><dd>${money(load.broker_rate)}</dd>
          <dt>Пробіг з вантажем</dt><dd>${num(load.loaded_miles)} миль</dd>
          <dt>Ставка за милю</dt><dd>${money(load.broker_rate / load.loaded_miles)}</dd>
          <dt>Макс. оплата водію</dt><dd>${money(load.broker_rate * 0.9)} <span class="muted small">(маржа ≥ 10%)</span></dd></dl></section>
      </div>
      ${load.status === "new" ? `<section class="panel panel--flush"><div class="panel__head"><h2>Підбір водія</h2>
        <span class="muted small">S = 0,7·M% + 0,3·(1 − D<sub>dh</sub>/300)</span></div><div id="cands"><div class="empty">Розрахунок…</div></div></section>` : ""}`;

    if (load.status !== "new") return;
    $("#edit-load").onclick = () => loadForm(load);
    $("#cancel-load").onclick = async () => {
      if (!confirm("Скасувати вантаж?")) return;
      await Api.post(`/api/loads/${id}/cancel`);
      toast("Вантаж скасовано");
      route();
    };
    const cands = await Api.get(`/api/loads/${id}/candidates`);
    cands.forEach((c) => { c.__dim = !c.eligible; });
    $("#cands").innerHTML = table([
      { title: "Водій", render: (c) => `<b>${esc(c.driver.full_name)}</b><div class="muted small">${esc(c.driver.vehicle?.unit_number || "без фургона")} · $${c.driver.rate_per_mile}/миля</div>` },
      { title: "Зараз у", render: (c) => esc(c.driver.current_city.label) },
      { title: "Порожній, mi", num: true, render: (c) => num(c.deadhead_miles) },
      { title: "Доїзд, год", num: true, render: (c) => c.hours_to_pickup },
      { title: "Оплата водію", num: true, render: (c) => money0(c.economics.driver_pay) },
      { title: "Маржа", num: true, render: (c) => `${money0(c.economics.margin_amount)} ${marginBadge(c.economics.margin_percent)}` },
      { title: "Оцінка S", num: true, render: (c) => c.eligible ? c.score.toFixed(3) : "—" },
      { title: "", render: (c) => c.eligible
        ? `<button class="btn btn--primary btn--small" data-book="${c.driver.id}">Забронювати</button>`
        : c.reasons.map((r) => `<div class="reason">${esc(r)}</div>`).join("") },
    ], cands, { empty: "Немає вільних водіїв" });
    view.querySelectorAll("[data-book]").forEach((b) => b.addEventListener("click", async () => {
      const c = cands.find((x) => String(x.driver.id) === b.dataset.book);
      if (!confirm(`Забронювати рейс для ${c.driver.full_name}?\nМаржа: ${money(c.economics.margin_amount)} (${c.economics.margin_percent}%)`)) return;
      try {
        const trip = await Api.post(`/api/loads/${id}/book`, { driver_id: c.driver.id });
        toast(`Рейс №${trip.id} заброньовано`);
        location.hash = `#/trips/${trip.id}`;
      } catch (e) { toast(e.message, true); }
    }));
  }

  // ---------- рейси
  async function tripsPage() {
    const me = Api.user();
    setPage(me.role === "driver" ? "Мої рейси" : "Рейси");
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    const status = params.get("status") || "";
    view.innerHTML = `
      <div class="filters">${select("f-status", "Статус", [["", "Активні"], ["all", "Усі"], ...FLOW.map((s) => [s, TRIP[s][0]]), ["cancelled", "Скасовані"]], status)}</div>
      <section class="panel panel--flush" id="trips-table"></section>`;
    $("[name=f-status]").onchange = (e) => (location.hash = "#/trips?status=" + e.target.value);
    const q = status === "" ? "?active=true" : status === "all" ? "" : `?status=${status}`;
    const rows = await Api.get("/api/trips" + q);
    $("#trips-table").innerHTML = table([
      { title: "Рейс", render: (t) => `<b>№${t.id}</b><div class="muted small">${esc(t.load.reference)}</div>` },
      { title: "Маршрут", render: (t) => `${esc(t.load.pickup_city.label)} → ${esc(t.load.delivery_city.label)}` },
      { title: "Завантаження", render: (t) => dt(t.load.pickup_at) },
      ...(me.role === "driver" ? [] : [{ title: "Водій", render: (t) => esc(t.driver.full_name) }]),
      ...(me.role === "driver" ? [{ title: "Оплата", num: true, render: (t) => money0(t.driver_pay) }] : [
        { title: "Брокер", render: (t) => esc(t.load.broker.name) },
        { title: "Маржа", num: true, render: (t) => `${money0(t.margin_amount)} ${marginBadge(t.margin_percent)}` }]),
      { title: "Статус", render: (t) => badge(TRIP, t.status) },
    ], rows, { onRow: true, empty: "Рейсів немає" });
    bindRows($("#trips-table"), rows, (t) => (location.hash = `#/trips/${t.id}`));
  }

  async function tripDetail(id) {
    const me = Api.user();
    const t = await Api.get(`/api/trips/${id}`);
    const driverMoves = ["at_pickup", "loaded", "in_transit", "delivered"];
    const moves = t.next_statuses.filter((s) => me.role !== "driver" || driverMoves.includes(s));
    setPage(`Рейс №${t.id}`, `<div class="actions">${moves.map((s) =>
      `<button class="btn ${s === "cancelled" ? "btn--danger" : "btn--primary"}" data-move="${s}">${s === "cancelled" ? "Скасувати рейс" : "→ " + TRIP[s][0]}</button>`).join("")}</div>`);
    const step = FLOW.indexOf(t.status);
    view.innerHTML = `
      <section class="panel">
        <div style="display:flex;justify-content:space-between;align-items:center">${badge(TRIP, t.status)}
          <span class="muted small">Заброньовано ${dt(t.booked_at)} · диспетчер ${esc(t.dispatcher.full_name)}</span></div>
        <div class="progress">${FLOW.map((_, i) => `<span class="${t.status !== "cancelled" && i <= step ? "on" : ""}"></span>`).join("")}</div>
      </section>
      <div class="grid grid--3">
        <section class="panel"><h2>Маршрут</h2><dl class="facts">
          <dt>Вантаж</dt><dd>${esc(t.load.reference)}</dd>
          <dt>Звідки</dt><dd>${esc(t.load.pickup_city.label)}<div class="muted small">${dt(t.load.pickup_at)}</div></dd>
          <dt>Куди</dt><dd>${esc(t.load.delivery_city.label)}<div class="muted small">${dt(t.load.delivery_at)}</div></dd>
          <dt>Пробіг</dt><dd>${num(t.load.loaded_miles)} + ${num(t.deadhead_miles)} порожніх</dd>
          <dt>Вантаж</dt><dd>${num(t.load.weight_lb)} lb · ${t.load.pieces} місць</dd></dl></section>
        <section class="panel"><h2>Водій і фургон</h2><dl class="facts">
          <dt>Водій</dt><dd>${esc(t.driver.full_name)}</dd><dt>Телефон</dt><dd>${esc(t.driver.phone)}</dd>
          <dt>Фургон</dt><dd>${esc(t.vehicle.unit_number)}<div class="muted small">${esc(t.vehicle.model)}</div></dd>
          ${me.role === "driver" ? "" : `<dt>Брокер</dt><dd>${esc(t.load.broker.name)}<div class="muted small">${esc(t.load.broker.contact_name || "")} ${esc(t.load.broker.phone || "")}</div></dd>`}</dl></section>
        <section class="panel"><h2>Фінанси</h2><dl class="facts">
          ${me.role === "driver" ? `<dt>Ваша оплата</dt><dd>${money(t.driver_pay)}</dd>` : `
          <dt>Ставка брокера</dt><dd>${money(t.broker_rate)}</dd><dt>Оплата водію</dt><dd>${money(t.driver_pay)}</dd>
          <dt>Маржа</dt><dd>${money(t.margin_amount)} ${marginBadge(t.margin_percent)}</dd>`}</dl></section>
      </div>
      <div class="grid grid--2">
        <section class="panel"><h2>Документи</h2><div id="docs"></div>
          <form id="upload" class="form" style="margin-top:14px"><div class="form__row">
            ${select("doc_type", "Тип документа", Object.entries(DOCS), "pod")}
            <label>Файл (PDF, JPG, PNG до 10 МБ)<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required></label></div>
            <div class="form__actions"><button class="btn btn--primary">Завантажити</button></div></form></section>
        <section class="panel"><h2>Історія статусів</h2><ul class="timeline">${t.history.slice().reverse().map((h) => `
          <li><span class="dot"></span><div>${badge(TRIP, h.to_status)} <span class="muted small">${dt(h.changed_at)} · ${esc(h.changed_by.full_name)}</span>
          ${h.comment ? `<div class="small">${esc(h.comment)}</div>` : ""}</div></li>`).join("")}</ul></section>
      </div>`;

    $("#docs").innerHTML = t.documents.length ? table([
      { title: "Тип", render: (d) => esc(DOCS[d.doc_type]) },
      { title: "Файл", render: (d) => `<a href="#" data-doc="${d.id}" data-name="${esc(d.filename)}">${esc(d.filename)}</a>` },
      { title: "Додано", render: (d) => dt(d.uploaded_at) },
    ], t.documents) : `<div class="muted">Документів ще немає</div>`;
    view.querySelectorAll("[data-doc]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      Api.download(`/api/trips/documents/${a.dataset.doc}`, a.dataset.name).catch((err) => toast(err.message, true));
    }));
    $("#upload").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        await Api.upload(`/api/trips/${id}/documents`, new FormData(e.target));
        toast("Документ завантажено");
        route();
      } catch (err) { toast(err.message, true); }
    });
    document.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", async () => {
      const s = b.dataset.move;
      const comment = s === "cancelled" ? prompt("Причина скасування:") : null;
      if (s === "cancelled" && comment === null) return;
      try {
        await Api.post(`/api/trips/${id}/status`, { status: s, comment });
        toast(`Статус: ${TRIP[s][0]}`);
        route();
      } catch (err) { toast(err.message, true); }
    }));
  }

  // ---------- водії
  async function driversPage() {
    setPage("Водії", `<button class="btn btn--primary" id="new-driver">+ Новий водій</button>`);
    const rows = await Api.get("/api/drivers");
    view.innerHTML = `<section class="panel panel--flush" id="drivers-table"></section>`;
    $("#drivers-table").innerHTML = table([
      { title: "Водій", render: (d) => `<b>${esc(d.full_name)}</b><div class="muted small">${esc(d.phone)}</div>` },
      { title: "Фургон", render: (d) => d.vehicle ? `${esc(d.vehicle.unit_number)}<div class="muted small">${d.vehicle.max_payload_lb} lb · ${d.vehicle.cargo_length_in}×${d.vehicle.cargo_width_in}×${d.vehicle.cargo_height_in}</div>` : "—" },
      { title: "Дім", render: (d) => esc(d.home_city.label) },
      { title: "Зараз у", render: (d) => esc(d.current_city.label) },
      { title: "$/миля", num: true, render: (d) => d.rate_per_mile },
      { title: "Статус", render: (d) => badge(DRIVER, d.status) },
    ], rows, { onRow: true });
    bindRows($("#drivers-table"), rows, driverForm);
    $("#new-driver").onclick = () => driverForm();
  }

  async function driverForm(d) {
    const [cities, vehicles] = await Promise.all([ref("cities", "/api/cities"), Api.get("/api/vehicles")]);
    const cityOpts = cities.map((c) => [c.id, c.label]);
    const v = d || {};
    openForm(d ? d.full_name : "Новий водій", `
      <div class="form__row">${field("full_name", "ПІБ", "required", v.full_name)}${field("phone", "Телефон", "required", v.phone)}${field("email", "Email", 'type="email"', v.email)}</div>
      <div class="form__row">${select("home_city_id", "Місто проживання", cityOpts, v.home_city?.id)}${select("current_city_id", "Поточне місто", cityOpts, v.current_city?.id)}</div>
      <div class="form__row">${field("rate_per_mile", "Ставка, $/миля", 'type="number" step="0.05" min="0.1" required', v.rate_per_mile ?? "1.55")}
        ${select("vehicle_id", "Фургон", [["", "— без фургона —"], ...vehicles.map((x) => [x.id, `${x.unit_number} · ${x.model}`])], v.vehicle?.id ?? "")}
        ${select("status", "Статус", Object.entries(DRIVER).map(([k, [t]]) => [k, t]), v.status ?? "available")}</div>`,
    async (data) => {
      if (d) await Api.put(`/api/drivers/${d.id}`, data); else await Api.post("/api/drivers", data);
      toast("Водія збережено");
      route();
    });
  }

  // ---------- брокери
  async function brokersPage() {
    setPage("Брокери", `<button class="btn btn--primary" id="new-broker">+ Новий брокер</button>`);
    const rows = await Api.get("/api/brokers");
    view.innerHTML = `<section class="panel panel--flush" id="brokers-table"></section>`;
    $("#brokers-table").innerHTML = table([
      { title: "Брокер", render: (b) => `<b>${esc(b.name)}</b>` },
      { title: "MC", render: (b) => esc(b.mc_number) },
      { title: "Контакт", render: (b) => `${esc(b.contact_name || "—")}<div class="muted small">${esc(b.email || "")}</div>` },
      { title: "Телефон", render: (b) => esc(b.phone || "—") },
      { title: "Оплата, днів", num: true, render: (b) => b.payment_terms_days },
    ], rows, { onRow: true });
    bindRows($("#brokers-table"), rows, brokerForm);
    $("#new-broker").onclick = () => brokerForm();
  }

  function brokerForm(b) {
    const v = b || {};
    openForm(b ? b.name : "Новий брокер", `
      <div class="form__row">${field("name", "Назва компанії", "required", v.name)}${field("mc_number", "MC-номер", 'required placeholder="MC-123456"', v.mc_number)}</div>
      <div class="form__row">${field("contact_name", "Контактна особа", "", v.contact_name)}${field("email", "Email", 'type="email"', v.email)}${field("phone", "Телефон", "", v.phone)}</div>
      <div class="form__row">${field("payment_terms_days", "Термін оплати, днів", 'type="number" min="0" max="120"', v.payment_terms_days ?? 30)}</div>
      <label>Примітки<textarea name="notes" rows="2">${esc(v.notes)}</textarea></label>`,
    async (data) => {
      if (b) await Api.put(`/api/brokers/${b.id}`, data); else await Api.post("/api/brokers", data);
      resetCache("brokers");
      toast("Брокера збережено");
      route();
    });
  }

  // ---------- фургони
  async function vehiclesPage() {
    setPage("Фургони", `<button class="btn btn--primary" id="new-vehicle">+ Новий фургон</button>`);
    const rows = await Api.get("/api/vehicles");
    view.innerHTML = `<section class="panel panel--flush" id="vehicles-table"></section>`;
    $("#vehicles-table").innerHTML = table([
      { title: "Номер", render: (x) => `<b>${esc(x.unit_number)}</b>` },
      { title: "Модель", render: (x) => esc(x.model) },
      { title: "Кузов Д×Ш×В, in", render: (x) => `${x.cargo_length_in}×${x.cargo_width_in}×${x.cargo_height_in}` },
      { title: "Вантажопідйомність, lb", num: true, render: (x) => num(x.max_payload_lb) },
      { title: "Стан", render: (x) => x.is_active ? badge(DRIVER, "available").replace("Вільний", "Активний") : badge(DRIVER, "off_duty").replace("Не працює", "Неактивний") },
    ], rows, { onRow: true });
    bindRows($("#vehicles-table"), rows, vehicleForm);
    $("#new-vehicle").onclick = () => vehicleForm();
  }

  function vehicleForm(x) {
    const v = x || {};
    openForm(x ? x.unit_number : "Новий фургон", `
      <div class="form__row">${field("unit_number", "Номер", "required", v.unit_number)}${field("model", "Модель", "required", v.model ?? "Mercedes-Benz Sprinter 170")}</div>
      <div class="form__row">${field("cargo_length_in", "Довжина, in", 'type="number" required', v.cargo_length_in ?? 170)}${field("cargo_width_in", "Ширина, in", 'type="number" required', v.cargo_width_in ?? 70)}
        ${field("cargo_height_in", "Висота, in", 'type="number" required', v.cargo_height_in ?? 79)}${field("max_payload_lb", "Вантажопідйомність, lb", 'type="number" required', v.max_payload_lb ?? 3500)}</div>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="is_active" style="width:auto" ${v.is_active === false ? "" : "checked"}> Активний</label>`,
    async (data) => {
      if (x) await Api.put(`/api/vehicles/${x.id}`, data); else await Api.post("/api/vehicles", data);
      toast("Фургон збережено");
      route();
    });
  }

  // ---------- звіти
  async function reportsPage() {
    setPage("Звіти", `<button class="btn" id="csv">Експорт рейсів у CSV</button>`);
    const params = new URLSearchParams(location.hash.split("?")[1] || "");
    const to = params.get("to") || isoDate(new Date());
    const from = params.get("from") || isoDate(new Date(Date.now() - 30 * 864e5));
    view.innerHTML = `
      <div class="filters">${field("from", "З", 'type="date"', from)}${field("to", "По", 'type="date"', to)}<button class="btn" id="r-apply">Показати</button></div>
      <div class="grid grid--4" id="r-kpi"></div>
      <section class="panel"><h2>Маржа за брокерами</h2><div class="bars" id="r-bars"></div></section>
      <div class="grid grid--2">
        <section class="panel panel--flush"><div class="panel__head"><h2>Прибутковість брокерів</h2></div><div id="r-brokers"></div></section>
        <section class="panel panel--flush"><div class="panel__head"><h2>Результати диспетчерів</h2></div><div id="r-disp"></div></section>
      </div>`;
    const qs = `?date_from=${from}&date_to=${to}`;
    $("#r-apply").onclick = () => (location.hash = `#/reports?from=${$("[name=from]").value}&to=${$("[name=to]").value}`);
    $("#csv").onclick = () => Api.download("/api/reports/trips.csv" + qs, `trips_${from}_${to}.csv`).catch((e) => toast(e.message, true));
    const [s, brokers, disp] = await Promise.all([
      Api.get("/api/reports/summary" + qs), Api.get("/api/reports/brokers" + qs), Api.get("/api/reports/dispatchers" + qs)]);
    $("#r-kpi").innerHTML = `
      <div class="kpi"><div class="kpi__label">Рейсів</div><div class="kpi__value">${s.trips}</div><div class="kpi__note">скасовано: ${s.cancelled}</div></div>
      <div class="kpi"><div class="kpi__label">Дохід від брокерів</div><div class="kpi__value">${money0(s.revenue)}</div><div class="kpi__note">водіям: ${money0(s.driver_pay)}</div></div>
      <div class="kpi"><div class="kpi__label">Маржа</div><div class="kpi__value">${money0(s.margin)}</div><div class="kpi__note">${s.margin_percent}% від доходу</div></div>
      <div class="kpi"><div class="kpi__label">Порожній пробіг</div><div class="kpi__value">${s.deadhead_share}%</div><div class="kpi__note">${num(s.deadhead_miles)} з ${num(s.loaded_miles + s.deadhead_miles)} миль</div></div>`;
    const max = Math.max(1, ...brokers.map((b) => b.margin));
    $("#r-bars").innerHTML = brokers.length ? brokers.map((b) => `<div class="bar"><span>${esc(b.broker)}</span>
      <div class="bar__track"><div class="bar__fill" style="width:${(b.margin / max) * 100}%"></div></div><b class="num">${money0(b.margin)}</b></div>`).join("")
      : `<div class="muted">Немає даних за період</div>`;
    $("#r-brokers").innerHTML = table([
      { title: "Брокер", render: (b) => esc(b.broker) },
      { title: "Рейсів", num: true, render: (b) => b.trips },
      { title: "Дохід", num: true, render: (b) => money0(b.revenue) },
      { title: "Маржа", num: true, render: (b) => marginBadge(b.margin_percent) },
      { title: "$/миля", num: true, render: (b) => b.avg_rpm.toFixed(2) },
    ], brokers);
    $("#r-disp").innerHTML = table([
      { title: "Диспетчер", render: (d) => esc(d.dispatcher) },
      { title: "Рейсів", num: true, render: (d) => d.trips },
      { title: "Дохід", num: true, render: (d) => money0(d.revenue) },
      { title: "Маржа", num: true, render: (d) => money0(d.margin) },
    ], disp);
  }

  // ---------- користувачі
  async function usersPage() {
    setPage("Користувачі", `<button class="btn btn--primary" id="new-user">+ Новий користувач</button>`);
    const rows = await Api.get("/api/users");
    view.innerHTML = `<section class="panel panel--flush" id="users-table"></section>`;
    $("#users-table").innerHTML = table([
      { title: "Ім'я", render: (u) => `<b>${esc(u.full_name)}</b>` },
      { title: "Email", render: (u) => esc(u.email) },
      { title: "Роль", render: (u) => esc(ROLE[u.role]) },
      { title: "Стан", render: (u) => u.is_active ? '<span class="badge badge--ok">Активний</span>' : '<span class="badge badge--bad">Заблоковано</span>' },
      { title: "", render: (u) => `<button class="btn btn--small" data-toggle="${u.id}" data-active="${!u.is_active}">${u.is_active ? "Заблокувати" : "Розблокувати"}</button>` },
    ], rows);
    view.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", async () => {
      try { await Api.patch(`/api/users/${b.dataset.toggle}/active?active=${b.dataset.active}`); route(); } catch (e) { toast(e.message, true); }
    }));
    $("#new-user").onclick = async () => {
      const drivers = await Api.get("/api/drivers");
      openForm("Новий користувач", `
        <div class="form__row">${field("full_name", "Ім'я", "required")}${field("email", "Email", 'type="email" required')}${field("password", "Пароль (мін. 8 символів)", 'type="password" minlength="8" required')}</div>
        <div class="form__row">${select("role", "Роль", Object.entries(ROLE), "dispatcher")}
          ${select("driver_id", "Картка водія (для ролі «Водій»)", [["", "—"], ...drivers.map((d) => [d.id, d.full_name])], "")}</div>`,
      async (data) => { await Api.post("/api/users", data); toast("Користувача створено"); route(); });
    };
  }

  // ------------------------------------------------------------------ маршрутизація
  const NAV = {
    admin: [["#/dashboard", "Головна"], ["#/loads", "Вантажі"], ["#/trips", "Рейси"], ["#/drivers", "Водії"],
      ["#/vehicles", "Фургони"], ["#/brokers", "Брокери"], ["#/reports", "Звіти"], ["#/users", "Користувачі"]],
    dispatcher: [["#/dashboard", "Головна"], ["#/loads", "Вантажі"], ["#/trips", "Рейси"], ["#/drivers", "Водії"],
      ["#/vehicles", "Фургони"], ["#/brokers", "Брокери"], ["#/reports", "Звіти"]],
    driver: [["#/trips", "Мої рейси"]],
  };

  const ROUTES = [
    [/^#\/dashboard$/, dashboard, ["admin", "dispatcher"]],
    [/^#\/loads$/, loadsPage, ["admin", "dispatcher"]],
    [/^#\/loads\/(\d+)$/, loadDetail, ["admin", "dispatcher"]],
    [/^#\/trips$/, tripsPage],
    [/^#\/trips\/(\d+)$/, tripDetail],
    [/^#\/drivers$/, driversPage, ["admin", "dispatcher"]],
    [/^#\/vehicles$/, vehiclesPage, ["admin", "dispatcher"]],
    [/^#\/brokers$/, brokersPage, ["admin", "dispatcher"]],
    [/^#\/reports$/, reportsPage, ["admin", "dispatcher"]],
    [/^#\/users$/, usersPage, ["admin"]],
  ];

  function showLogin() {
    $("#app").classList.add("hidden");
    $("#login-screen").classList.remove("hidden");
  }

  async function route() {
    const me = Api.user();
    if (!Api.token() || !me) return showLogin();
    $("#login-screen").classList.add("hidden");
    $("#app").classList.remove("hidden");
    $("#user-name").textContent = me.full_name;
    $("#user-role").textContent = ROLE[me.role];

    const home = me.role === "driver" ? "#/trips" : "#/dashboard";
    if (!location.hash || location.hash === "#/login") { location.hash = home; return; }
    const path = location.hash.split("?")[0];
    $("#nav").innerHTML = NAV[me.role].map(([h, t]) =>
      `<a href="${h}" class="${path.startsWith(h) ? "active" : ""}">${t}</a>`).join("");

    const match = ROUTES.find(([re]) => re.test(path));
    if (!match || (match[2] && !match[2].includes(me.role))) { location.hash = home; return; }
    closeModal();
    view.innerHTML = `<div class="empty">Завантаження…</div>`;
    try {
      await match[1](...path.match(match[0]).slice(1));
    } catch (err) {
      view.innerHTML = `<div class="panel error">${esc(err.message)}</div>`;
    }
  }

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const data = await Api.post("/api/auth/login", { email: f.get("email"), password: f.get("password") });
      Api.saveSession(data);
      $("#login-error").classList.add("hidden");
      location.hash = data.user.role === "driver" ? "#/trips" : "#/dashboard";
      route();
    } catch (err) {
      $("#login-error").textContent = err.message;
      $("#login-error").classList.remove("hidden");
    }
  });
  $("#logout").addEventListener("click", () => { Api.clearSession(); location.hash = "#/login"; showLogin(); });
  window.addEventListener("hashchange", route);
  route();
})();
