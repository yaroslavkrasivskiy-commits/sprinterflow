// Панель з заголовком. Використовується на всіх сторінках з таблицями і картками.
export default function Panel({ title, extra, flush, children }) {
  return (
    <section className={`panel ${flush ? "panel--flush" : ""}`}>
      {flush ? (title || extra) && <div className="panel__head"><h2>{title}</h2>{extra}</div> : title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
