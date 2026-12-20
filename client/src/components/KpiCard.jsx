// Картка ключового показника. Використовується на головній сторінці і на сторінці звітів.
export default function KpiCard({ label, value, note }) {
  return (
    <div className="kpi">
      <div className="kpi__label">{label}</div>
      <div className="kpi__value">{value}</div>
      {note && <div className="kpi__note">{note}</div>}
    </div>
  );
}
