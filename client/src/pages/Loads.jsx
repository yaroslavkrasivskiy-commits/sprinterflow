import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import DataTable from "../components/DataTable.jsx";
import FormModal from "../components/FormModal.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useToast } from "../components/Toast.jsx";
import { api } from "../api.js";
import { useApi } from "../hooks.js";
import { loadFields } from "../forms.js";
import { dt, LOAD, money0, num } from "../format.js";

export default function Loads() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "new";
  const q = params.get("q") || "";
  const [form, setForm] = useState({ status, q });
  const [modal, setModal] = useState(null);

  const query = new URLSearchParams({ q });
  if (status) query.set("status", status);
  const loads = useApi(`/api/loads?${query}`);

  const openNew = async () => {
    const [brokers, cities] = await Promise.all([api.get("/api/brokers"), api.get("/api/cities")]);
    setModal({ brokers, cities });
  };
  usePageHeader("Вантажі", <button className="btn btn--primary" onClick={openNew}>+ Новий вантаж</button>);

  return (
    <>
      <div className="filters">
        <label>Статус
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="">Усі</option><option value="new">Нові</option><option value="booked">Заброньовані</option><option value="cancelled">Скасовані</option>
          </select>
        </label>
        <label>Пошук<input placeholder="номер вантажу або брокер" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} /></label>
        <button className="btn" onClick={() => setParams({ status: form.status, q: form.q })}>Застосувати</button>
      </div>
      <Panel flush>
        {!loads.data ? <Loading error={loads.error} /> : (
          <DataTable rows={loads.data} empty="Вантажів за цими умовами немає" onRowClick={(l) => navigate(`/loads/${l.id}`)} columns={[
            { title: "Номер", render: (l) => <><b>{l.reference}</b><div className="muted small">{l.source}</div></> },
            { title: "Брокер", render: (l) => l.broker.name },
            { title: "Маршрут", render: (l) => `${l.pickup_city.label} → ${l.delivery_city.label}` },
            { title: "Завантаження", render: (l) => dt(l.pickup_at) },
            { title: "Милі", num: true, render: (l) => num(l.loaded_miles) },
            { title: "Вага, lb", num: true, render: (l) => num(l.weight_lb) },
            { title: "Ставка", num: true, render: (l) => money0(l.broker_rate) },
            { title: "$/миля", num: true, render: (l) => (l.broker_rate / l.loaded_miles).toFixed(2) },
            { title: "Статус", render: (l) => <StatusBadge map={LOAD} value={l.status} /> },
          ]} />
        )}
      </Panel>
      {modal && (
        <FormModal title="Новий вантаж" fields={loadFields(modal.brokers, modal.cities)} onClose={() => setModal(null)}
          onSubmit={async (data) => { const saved = await api.post("/api/loads", data); toast("Вантаж додано"); navigate(`/loads/${saved.id}`); }} />
      )}
    </>
  );
}
