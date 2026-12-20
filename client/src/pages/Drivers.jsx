import Directory from "./Directory.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../api.js";
import { driverFields, driverInitial } from "../forms.js";
import { DRIVER } from "../format.js";

export default function Drivers() {
  return (
    <Directory title="Водії" path="/api/drivers" newLabel="+ Новий водій" formTitle={(d) => d.full_name} initial={driverInitial}
      getForm={async () => driverFields(await api.get("/api/cities"), await api.get("/api/vehicles"))}
      columns={[
        { title: "Водій", render: (d) => <><b>{d.full_name}</b><div className="muted small">{d.phone}</div></> },
        { title: "Фургон", render: (d) => (d.vehicle ? <>{d.vehicle.unit_number}<div className="muted small">{d.vehicle.max_payload_lb} lb · {d.vehicle.cargo_length_in}×{d.vehicle.cargo_width_in}×{d.vehicle.cargo_height_in}</div></> : "—") },
        { title: "Дім", render: (d) => d.home_city.label },
        { title: "Зараз у", render: (d) => d.current_city.label },
        { title: "$/миля", num: true, render: (d) => d.rate_per_mile.toFixed(2) },
        { title: "Статус", render: (d) => <StatusBadge map={DRIVER} value={d.status} /> },
      ]} />
  );
}
