import { useNavigate, useSearchParams } from "react-router-dom";
import DataTable from "../components/DataTable.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import StatusBadge, { MarginBadge } from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useAuth } from "../auth.jsx";
import { useApi } from "../hooks.js";
import { dt, FLOW, money0, TRIP } from "../format.js";

export default function Trips() {
  const { user } = useAuth();
  const isDriver = user.role === "driver";
  usePageHeader(isDriver ? "Мої рейси" : "Рейси");
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "";
  const q = status === "" ? "?active=true" : status === "all" ? "" : `?status=${status}`;
  const trips = useApi(`/api/trips${q}`);

  const columns = [
    { title: "Рейс", render: (t) => <><b>№{t.id}</b><div className="muted small">{t.load.reference}</div></> },
    { title: "Маршрут", render: (t) => `${t.load.pickup_city.label} → ${t.load.delivery_city.label}` },
    { title: "Завантаження", render: (t) => dt(t.load.pickup_at) },
    ...(isDriver
      ? [{ title: "Оплата", num: true, render: (t) => money0(t.driver_pay) }]
      : [{ title: "Водій", render: (t) => t.driver.full_name },
        { title: "Брокер", render: (t) => t.load.broker.name },
        { title: "Маржа", num: true, render: (t) => <>{money0(t.margin_amount)} <MarginBadge percent={t.margin_percent} /></> }]),
    { title: "Статус", render: (t) => <StatusBadge map={TRIP} value={t.status} /> },
  ];

  return (
    <>
      <div className="filters">
        <label>Статус
          <select value={status} onChange={(e) => setParams({ status: e.target.value })}>
            <option value="">Активні</option><option value="all">Усі</option>
            {FLOW.map((s) => <option key={s} value={s}>{TRIP[s][0]}</option>)}
            <option value="cancelled">Скасовані</option>
          </select>
        </label>
      </div>
      <Panel flush>
        {!trips.data ? <Loading error={trips.error} /> :
          <DataTable rows={trips.data} columns={columns} empty="Рейсів немає" onRowClick={(t) => navigate(`/trips/${t.id}`)} />}
      </Panel>
    </>
  );
}
