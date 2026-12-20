import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import DataTable from "../components/DataTable.jsx";
import KpiCard from "../components/KpiCard.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import { MarginBadge } from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useToast } from "../components/Toast.jsx";
import { api } from "../api.js";
import { useApi } from "../hooks.js";
import { isoDate, money0, num } from "../format.js";

export default function Reports() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const to = params.get("to") || isoDate(new Date());
  const from = params.get("from") || isoDate(new Date(Date.now() - 30 * 864e5));
  const [form, setForm] = useState({ from, to });
  const qs = `?date_from=${from}&date_to=${to}`;
  const summary = useApi(`/api/reports/summary${qs}`);
  const brokers = useApi(`/api/reports/brokers${qs}`);
  const disp = useApi(`/api/reports/dispatchers${qs}`);

  usePageHeader("Звіти", (
    <button className="btn" onClick={() => api.download(`/api/reports/trips.csv${qs}`, `trips_${from}_${to}.csv`).catch((e) => toast(e.message, true))}>
      Експорт рейсів у CSV
    </button>
  ), [qs]);

  const s = summary.data;
  const max = Math.max(1, ...(brokers.data || []).map((b) => b.margin));
  return (
    <>
      <div className="filters">
        <label>З<input type="date" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></label>
        <label>По<input type="date" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
        <button className="btn" onClick={() => setParams(form)}>Показати</button>
      </div>
      {!s ? <Loading error={summary.error} /> : (
        <div className="grid grid--4">
          <KpiCard label="Рейсів" value={s.trips} note={`скасовано: ${s.cancelled}`} />
          <KpiCard label="Дохід від брокерів" value={money0(s.revenue)} note={`водіям: ${money0(s.driver_pay)}`} />
          <KpiCard label="Маржа" value={money0(s.margin)} note={`${s.margin_percent}% від доходу`} />
          <KpiCard label="Порожній пробіг" value={`${s.deadhead_share}%`} note={`${num(s.deadhead_miles)} з ${num(s.loaded_miles + s.deadhead_miles)} миль`} />
        </div>
      )}
      <Panel title="Маржа за брокерами">
        <div className="bars">
          {(brokers.data || []).length ? brokers.data.map((b) => (
            <div className="bar" key={b.mc_number}><span>{b.broker}</span>
              <div className="bar__track"><div className="bar__fill" style={{ width: `${(b.margin / max) * 100}%` }} /></div>
              <b className="num">{money0(b.margin)}</b></div>
          )) : <div className="muted">Немає даних за період</div>}
        </div>
      </Panel>
      <div className="grid grid--2">
        <Panel flush title="Прибутковість брокерів">
          {!brokers.data ? <Loading error={brokers.error} /> : <DataTable rows={brokers.data} columns={[
            { title: "Брокер", render: (b) => b.broker },
            { title: "Рейсів", num: true, render: (b) => b.trips },
            { title: "Дохід", num: true, render: (b) => money0(b.revenue) },
            { title: "Маржа", num: true, render: (b) => <MarginBadge percent={b.margin_percent} /> },
            { title: "$/миля", num: true, render: (b) => b.avg_rpm.toFixed(2) },
          ]} />}
        </Panel>
        <Panel flush title="Результати диспетчерів">
          {!disp.data ? <Loading error={disp.error} /> : <DataTable rows={disp.data} columns={[
            { title: "Диспетчер", render: (d) => d.dispatcher },
            { title: "Рейсів", num: true, render: (d) => d.trips },
            { title: "Дохід", num: true, render: (d) => money0(d.revenue) },
            { title: "Маржа", num: true, render: (d) => money0(d.margin) },
          ]} />}
        </Panel>
      </div>
    </>
  );
}
