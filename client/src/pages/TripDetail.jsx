import { useState } from "react";
import { useParams } from "react-router-dom";
import DataTable from "../components/DataTable.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import StatusBadge, { MarginBadge } from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useToast } from "../components/Toast.jsx";
import { useAuth } from "../auth.jsx";
import { api } from "../api.js";
import { useApi } from "../hooks.js";
import { DOCS, dt, FLOW, money, num, TRIP } from "../format.js";

const DRIVER_MOVES = ["at_pickup", "loaded", "in_transit", "delivered"];

export default function TripDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const trip = useApi(`/api/trips/${id}`);
  const [docType, setDocType] = useState("pod");
  const [file, setFile] = useState(null);
  const isDriver = user.role === "driver";
  const t = trip.data;

  const move = async (s) => {
    const comment = s === "cancelled" ? prompt("Причина скасування:") : null;
    if (s === "cancelled" && comment === null) return;
    try {
      await api.post(`/api/trips/${id}/status`, { status: s, comment });
      toast(`Статус: ${TRIP[s][0]}`);
      trip.reload();
    } catch (e) { toast(e.message, true); }
  };

  const upload = async (e) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append("doc_type", docType);
    form.append("file", file);
    try {
      await api.upload(`/api/trips/${id}/documents`, form);
      toast("Документ завантажено");
      e.target.reset(); setFile(null);
      trip.reload();
    } catch (err) { toast(err.message, true); }
  };

  const moves = t ? t.next_statuses.filter((s) => !isDriver || DRIVER_MOVES.includes(s)) : [];
  usePageHeader(t ? `Рейс №${t.id}` : "Рейс", (
    <div className="actions">
      {moves.map((s) => (
        <button key={s} className={`btn ${s === "cancelled" ? "btn--danger" : "btn--primary"}`} onClick={() => move(s)}>
          {s === "cancelled" ? "Скасувати рейс" : `→ ${TRIP[s][0]}`}
        </button>
      ))}
    </div>
  ), [t?.status]);
  if (!t) return <Loading error={trip.error} />;

  const step = FLOW.indexOf(t.status);
  return (
    <>
      <Panel>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <StatusBadge map={TRIP} value={t.status} />
          <span className="muted small">Заброньовано {dt(t.booked_at)} · диспетчер {t.dispatcher.full_name}</span>
        </div>
        <div className="progress">{FLOW.map((s, i) => <span key={s} className={t.status !== "cancelled" && i <= step ? "on" : ""} />)}</div>
      </Panel>
      <div className="grid grid--3">
        <Panel title="Маршрут">
          <dl className="facts">
            <dt>Вантаж</dt><dd>{t.load.reference}</dd>
            <dt>Звідки</dt><dd>{t.load.pickup_city.label}<div className="muted small">{dt(t.load.pickup_at)}</div></dd>
            <dt>Куди</dt><dd>{t.load.delivery_city.label}<div className="muted small">{dt(t.load.delivery_at)}</div></dd>
            <dt>Пробіг</dt><dd>{num(t.load.loaded_miles)} + {num(t.deadhead_miles)} порожніх</dd>
            <dt>Вантаж</dt><dd>{num(t.load.weight_lb)} lb · {t.load.pieces} місць</dd>
          </dl>
        </Panel>
        <Panel title="Водій і фургон">
          <dl className="facts">
            <dt>Водій</dt><dd>{t.driver.full_name}</dd><dt>Телефон</dt><dd>{t.driver.phone}</dd>
            <dt>Фургон</dt><dd>{t.vehicle.unit_number}<div className="muted small">{t.vehicle.model}</div></dd>
            {!isDriver && <><dt>Брокер</dt><dd>{t.load.broker.name}<div className="muted small">{t.load.broker.contact_name} {t.load.broker.phone}</div></dd></>}
          </dl>
        </Panel>
        <Panel title="Фінанси">
          <dl className="facts">
            {isDriver ? <><dt>Ваша оплата</dt><dd>{money(t.driver_pay)}</dd></> : <>
              <dt>Ставка брокера</dt><dd>{money(t.broker_rate)}</dd>
              <dt>Оплата водію</dt><dd>{money(t.driver_pay)}</dd>
              <dt>Маржа</dt><dd>{money(t.margin_amount)} <MarginBadge percent={t.margin_percent} /></dd></>}
          </dl>
        </Panel>
      </div>
      <div className="grid grid--2">
        <Panel title="Документи">
          {t.documents.length ? (
            <DataTable rows={t.documents} columns={[
              { title: "Тип", render: (d) => DOCS[d.doc_type] },
              { title: "Файл", render: (d) => <a href="#" onClick={(e) => { e.preventDefault(); api.download(`/api/trips/documents/${d.id}`, d.filename).catch((err) => toast(err.message, true)); }}>{d.filename}</a> },
              { title: "Додано", render: (d) => dt(d.uploaded_at) },
            ]} />
          ) : <div className="muted">Документів ще немає</div>}
          <form className="form" style={{ marginTop: 14 }} onSubmit={upload}>
            <div className="form__row">
              <label>Тип документа
                <select value={docType} onChange={(e) => setDocType(e.target.value)}>
                  {Object.entries(DOCS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label>Файл (PDF, JPG, PNG до 10 МБ)<input type="file" accept=".pdf,.jpg,.jpeg,.png" required onChange={(e) => setFile(e.target.files[0])} /></label>
            </div>
            <div className="form__actions"><button className="btn btn--primary">Завантажити</button></div>
          </form>
        </Panel>
        <Panel title="Історія статусів">
          <ul className="timeline">
            {t.history.slice().reverse().map((h, i) => (
              <li key={i}><span className="dot" /><div><StatusBadge map={TRIP} value={h.to_status} /> <span className="muted small">{dt(h.changed_at)} · {h.changed_by.full_name}</span>
                {h.comment && <div className="small">{h.comment}</div>}</div></li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
