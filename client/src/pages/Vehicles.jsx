import Directory from "./Directory.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { vehicleFields } from "../forms.js";
import { num, VEHICLE } from "../format.js";

export default function Vehicles() {
  return (
    <Directory title="Фургони" path="/api/vehicles" newLabel="+ Новий фургон" formTitle={(v) => v.unit_number}
      getForm={async () => vehicleFields}
      columns={[
        { title: "Номер", render: (v) => <b>{v.unit_number}</b> },
        { title: "Модель", render: (v) => v.model },
        { title: "Кузов Д×Ш×В, in", render: (v) => `${v.cargo_length_in}×${v.cargo_width_in}×${v.cargo_height_in}` },
        { title: "Вантажопідйомність, lb", num: true, render: (v) => num(v.max_payload_lb) },
        { title: "Стан", render: (v) => <StatusBadge map={VEHICLE} value={v.is_active} /> },
      ]} />
  );
}
