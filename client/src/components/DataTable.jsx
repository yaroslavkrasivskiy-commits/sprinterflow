// Універсальна таблиця. Використовується на 10 сторінках: вантажі, рейси, водії, брокери, фургони, звіти тощо.
export default function DataTable({ columns, rows, onRowClick, empty = "Записів немає", dim }) {
  if (!rows || !rows.length) return <div className="empty">{empty}</div>;
  return (
    <table>
      <thead>
        <tr>{columns.map((c) => <th key={c.title} className={c.num ? "num" : ""}>{c.title}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.id ?? i} className={`${onRowClick ? "clickable" : ""} ${dim && dim(r) ? "dim" : ""}`}
              onClick={onRowClick ? () => onRowClick(r) : undefined}>
            {columns.map((c) => <td key={c.title} className={c.num ? "num" : ""}>{c.render(r)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
