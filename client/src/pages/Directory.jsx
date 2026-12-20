// Спільна сторінка довідника: таблиця + форма створення/редагування в модальному вікні.
// На ній побудовано сторінки «Водії», «Фургони» і «Брокери».
import { useState } from "react";
import DataTable from "../components/DataTable.jsx";
import FormModal from "../components/FormModal.jsx";
import Loading from "../components/Loading.jsx";
import Panel from "../components/Panel.jsx";
import { usePageHeader } from "../components/Page.jsx";
import { useToast } from "../components/Toast.jsx";
import { api } from "../api.js";
import { useApi } from "../hooks.js";

export default function Directory({ title, path, newLabel, columns, getForm, initial = (x) => x || {}, formTitle }) {
  const toast = useToast();
  const list = useApi(path);
  const [modal, setModal] = useState(null);

  const open = async (item) => setModal({ item, fields: await getForm() });
  usePageHeader(title, <button className="btn btn--primary" onClick={() => open(null)}>{newLabel}</button>);

  return (
    <>
      <Panel flush>
        {!list.data ? <Loading error={list.error} /> : <DataTable rows={list.data} columns={columns} onRowClick={open} />}
      </Panel>
      {modal && (
        <FormModal title={modal.item ? formTitle(modal.item) : newLabel.replace("+ ", "")} fields={modal.fields}
          initial={initial(modal.item)} onClose={() => setModal(null)}
          onSubmit={async (data) => {
            if (modal.item) await api.put(`${path}/${modal.item.id}`, data); else await api.post(path, data);
            toast("Збережено");
            list.reload();
          }} />
      )}
    </>
  );
}
