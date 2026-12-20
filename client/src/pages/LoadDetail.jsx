import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DataTable from "../components/DataTable.jsx";
import FormModal from "../components/FormModal.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import StatusBadge, { MarginBadge } from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useToast } from "../components/Toast.jsx";
import { api } from "../api.js";
import { useApi } from "../hooks.js";
import { loadFields, loadInitial } from "../forms.js";
import { dt, LOAD, money, money0, num } from "../format.js";

export default function LoadDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const load = useApi(`/api/loads/${id}`);
  const isNew = load.data?.status === "new";
  const cands = useApi(isNew ? `/api/loads/${id}/candidates` : null);
  const [modal, setModal] = useState(null);

  const edit = async () => {
    const [brokers, cities] = await Promise.all([api.get("/api/brokers"), api.get("/api/cities")]);
    setModal({ brokers, cities });
  };
  const cancel = async () => {
    if (!confirm("Скасувати вантаж?")) return;
    await api.post(`/api/loads/${id}/cancel`);
    toast("Вантаж скасовано");
    load.reload();
  };
  const book = async (c) => {
    if (!confirm(`Забронювати рейс для ${c.driver.full_name}?\nМаржа: ${money(c.economics.margin_amount)} (${c.economics.margin_percent}%)`)) return;
    try {
      const trip = await api.post(`/api/loads/${id}/book`, { driver_id: c.driver.id });
      toast(`Рейс №${trip.id} заброньовано`);
      navigate(`/trips/${trip.id}`);
    } catch (e) { toast(e.message, true); }
  };

  const l = load.data;
  const actions = !l ? null : isNew
    ? <div className="actions"><button className="btn" onClick={edit}>Редагувати</button><button className="btn btn--danger" onClick={cancel}>Скасувати вантаж</button></div>
    : l.trip_id ? <Link className="btn" to={`/trips/${l.trip_id}`}>Відкрити рейс №{l.trip_id}</Link> : null;
  usePageHeader(l ? `Вантаж ${l.reference}` : "Вантаж", actions, [l?.status, l?.trip_id]);
  if (!l) return <Loading error={load.error} />;

  return (
    <>
      <div className="grid grid--2">
        <Panel title="Інформація про вантаж">
          <dl className="facts">
            <dt>Статус</dt><dd><StatusBadge map={LOAD} value={l.status} /></dd>
            <dt>Брокер</dt><dd>{l.broker.name} · {l.broker.mc_number}</dd>
            <dt>Маршрут</dt><dd>{l.pickup_city.label} → {l.delivery_city.label}</dd>
            <dt>Завантаження</dt><dd>{dt(l.pickup_at)}</dd>
            <dt>Доставка</dt><dd>{dt(l.delivery_at)}</dd>
            <dt>Вантаж</dt><dd>{num(l.weight_lb)} lb · {l.pieces} місць · {l.length_in}×{l.width_in}×{l.height_in} in</dd>
            <dt>Примітки</dt><dd>{l.notes || "—"}</dd>
          </dl>
        </Panel>
        <Panel title="Економіка">
          <dl className="facts">
            <dt>Ставка брокера</dt><dd>{money(l.broker_rate)}</dd>
            <dt>Пробіг з вантажем</dt><dd>{num(l.loaded_miles)} миль</dd>
            <dt>Ставка за милю</dt><dd>{money(l.broker_rate / l.loaded_miles)}</dd>
            <dt>Макс. оплата водію</dt><dd>{money(l.broker_rate * 0.9)} <span className="muted small">(маржа ≥ 10%)</span></dd>
          </dl>
        </Panel>
      </div>
      {isNew && (
        <Panel flush title="Підбір водія" extra={<span className="muted small">S = 0,7·M% + 0,3·(1 − D<sub>dh</sub>/300)</span>}>
          {!cands.data ? <Loading error={cands.error} /> : (
            <DataTable rows={cands.data} empty="Немає вільних водіїв" dim={(c) => !c.eligible} columns={[
              { title: "Водій", render: (c) => <><b>{c.driver.full_name}</b><div className="muted small">{c.driver.vehicle?.unit_number || "без фургона"} · ${c.driver.rate_per_mile.toFixed(2)}/миля</div></> },
              { title: "Зараз у", render: (c) => c.driver.current_city.label },
              { title: "Порожній, mi", num: true, render: (c) => num(c.deadhead_miles) },
              { title: "Доїзд, год", num: true, render: (c) => c.hours_to_pickup },
              { title: "Оплата водію", num: true, render: (c) => money0(c.economics.driver_pay) },
              { title: "Маржа", num: true, render: (c) => <>{money0(c.economics.margin_amount)} <MarginBadge percent={c.economics.margin_percent} /></> },
              { title: "Оцінка S", num: true, render: (c) => (c.eligible ? c.score.toFixed(3) : "—") },
              { title: "", render: (c) => (c.eligible
                ? <button className="btn btn--primary btn--small" onClick={() => book(c)}>Забронювати</button>
                : c.reasons.map((r) => <div key={r} className="reason">{r}</div>)) },
            ]} />
          )}
        </Panel>
      )}
      {modal && (
        <FormModal title={`Вантаж ${l.reference}`} fields={loadFields(modal.brokers, modal.cities)} initial={loadInitial(l)}
          onClose={() => setModal(null)}
          onSubmit={async (data) => { await api.put(`/api/loads/${id}`, data); toast("Вантаж оновлено"); load.reload(); cands.reload(); }} />
      )}
    </>
  );
}
