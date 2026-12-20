import { useState } from "react";
import DataTable from "../components/DataTable.jsx";
import FormModal from "../components/FormModal.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useToast } from "../components/Toast.jsx";
import { api } from "../api.js";
import { useApi } from "../hooks.js";
import { userFields } from "../forms.js";
import { ROLE } from "../format.js";

const ACTIVE = { true: ["Активний", "ok"], false: ["Заблоковано", "bad"] };

export default function Users() {
  const toast = useToast();
  const users = useApi("/api/users");
  const [modal, setModal] = useState(null);
  const openNew = async () => setModal(userFields(await api.get("/api/drivers")));
  usePageHeader("Користувачі", <button className="btn btn--primary" onClick={openNew}>+ Новий користувач</button>);

  const toggle = async (u) => {
    try { await api.patch(`/api/users/${u.id}/active?active=${!u.is_active}`); users.reload(); } catch (e) { toast(e.message, true); }
  };

  return (
    <>
      <Panel flush>
        {!users.data ? <Loading error={users.error} /> : <DataTable rows={users.data} columns={[
          { title: "Ім'я", render: (u) => <b>{u.full_name}</b> },
          { title: "Email", render: (u) => u.email },
          { title: "Роль", render: (u) => ROLE[u.role] },
          { title: "Стан", render: (u) => <StatusBadge map={ACTIVE} value={u.is_active} /> },
          { title: "", render: (u) => <button className="btn btn--small" onClick={() => toggle(u)}>{u.is_active ? "Заблокувати" : "Розблокувати"}</button> },
        ]} />}
      </Panel>
      {modal && <FormModal title="Новий користувач" fields={modal} onClose={() => setModal(null)}
        onSubmit={async (data) => { await api.post("/api/users", data); toast("Користувача створено"); users.reload(); }} />}
    </>
  );
}
