import { Link, useNavigate } from "react-router-dom";
import DataTable from "../components/DataTable.jsx";
import KpiCard from "../components/KpiCard.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useApi } from "../hooks.js";
import { dt, money0, TRIP } from "../format.js";

export default function Dashboard() {
  usePageHeader("Головна");
  const navigate = useNavigate();
  const stats = useApi("/api/reports/dashboard");
  const trips = useApi("/api/trips?active=true");
  const loads = useApi("/api/loads?status=new");
  if (!stats.data || !trips.data || !loads.data) return <Loading error={stats.error || trips.error || loads.error} />;
  const d = stats.data;
  const total = d.drivers.available + d.drivers.on_trip + d.drivers.off_duty;
  return (
    <>
      <div className="grid grid--4">
        <KpiCard label="Нові вантажі" value={d.open_loads} note="чекають на водія" />
        <KpiCard label="Активні рейси" value={d.active_trips} note={`${d.awaiting_pod} чекають на POD`} />
        <KpiCard label="Водії" value={`${d.drivers.available} / ${total}`} note="вільні / усього" />
        <KpiCard label="Маржа за 7 днів" value={money0(d.week.margin)} note={`${d.week.trips} рейсів · ${d.week.margin_percent}%`} />
      </div>
      <div className="grid grid--2">
        <Panel flush title="Активні рейси" extra={<Link to="/trips">Усі рейси →</Link>}>
          <DataTable empty="Активних рейсів немає" rows={trips.data} onRowClick={(t) => navigate(`/trips/${t.id}`)} columns={[
            { title: "Рейс", render: (t) => `№${t.id}` },
            { title: "Маршрут", render: (t) => `${t.load.pickup_city.label} → ${t.load.delivery_city.label}` },
            { title: "Водій", render: (t) => t.driver.full_name },
            { title: "Статус", render: (t) => <StatusBadge map={TRIP} value={t.status} /> },
          ]} />
        </Panel>
        <Panel flush title="Нові вантажі" extra={<Link to="/loads">Усі вантажі →</Link>}>
          <DataTable empty="Нових вантажів немає" rows={loads.data} onRowClick={(l) => navigate(`/loads/${l.id}`)} columns={[
            { title: "Маршрут", render: (l) => `${l.pickup_city.label} → ${l.delivery_city.label}` },
            { title: "Завантаження", render: (l) => dt(l.pickup_at) },
            { title: "Ставка", num: true, render: (l) => money0(l.broker_rate) },
          ]} />
        </Panel>
      </div>
    </>
  );
}
