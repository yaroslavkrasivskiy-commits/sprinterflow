// Стан завантаження і помилки. Використовується на всіх сторінках з даними.
export default function Loading({ error }) {
  if (error) return <div className="panel error">{error}</div>;
  return <div className="empty">Завантаження…</div>;
}
