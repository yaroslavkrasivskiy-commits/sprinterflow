// Модальне вікно з формою. Використовується для вантажів, водіїв, брокерів, фургонів і користувачів.
import { useState } from "react";

export default function FormModal({ title, fields, initial = {}, onSubmit, onClose }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? f.default ?? ""])));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (name, v) => setValues((s) => ({ ...s, [name]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const data = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v === "" ? null : v]));
      await onSubmit(data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = [];
  for (const f of fields) {
    const last = rows[rows.length - 1];
    if (last && last.row === f.row && f.row != null) last.items.push(f); else rows.push({ row: f.row, items: [f] });
  }

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__box">
        <header className="modal__head"><h2>{title}</h2><button className="modal__close" onClick={onClose}>×</button></header>
        <form className="form" onSubmit={submit}>
          {rows.map((r, i) => (
            <div className="form__row" key={i}>
              {r.items.map((f) => <Field key={f.name} f={f} value={values[f.name]} onChange={(v) => set(f.name, v)} />)}
            </div>
          ))}
          {error && <p className="error">{error}</p>}
          <div className="form__actions">
            <button type="button" className="btn" onClick={onClose}>Скасувати</button>
            <button className="btn btn--primary" disabled={busy}>Зберегти</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({ f, value, onChange }) {
  if (f.type === "select") {
    return (
      <label>{f.label}
        <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
          {f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </label>
    );
  }
  if (f.type === "textarea") {
    return <label>{f.label}<textarea rows={2} value={value ?? ""} onChange={(e) => onChange(e.target.value)} /></label>;
  }
  if (f.type === "checkbox") {
    return (
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="checkbox" style={{ width: "auto" }} checked={!!value} onChange={(e) => onChange(e.target.checked)} /> {f.label}
      </label>
    );
  }
  return (
    <label>{f.label}
      <input type={f.type || "text"} value={value ?? ""} required={f.required} min={f.min} step={f.step}
             placeholder={f.placeholder} minLength={f.minLength} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
