import Directory from "./Directory.jsx";
import { brokerFields } from "../forms.js";

export default function Brokers() {
  return (
    <Directory title="Брокери" path="/api/brokers" newLabel="+ Новий брокер" formTitle={(b) => b.name}
      getForm={async () => brokerFields}
      columns={[
        { title: "Брокер", render: (b) => <b>{b.name}</b> },
        { title: "MC", render: (b) => b.mc_number },
        { title: "Контакт", render: (b) => <>{b.contact_name || "—"}<div className="muted small">{b.email}</div></> },
        { title: "Телефон", render: (b) => b.phone || "—" },
        { title: "Оплата, днів", num: true, render: (b) => b.payment_terms_days },
      ]} />
  );
}
