// Кольорова мітка статусу. Використовується на сторінках вантажів, рейсів, водіїв, фургонів, користувачів.
export default function StatusBadge({ map, value }) {
  const [text, color] = map[String(value)] || [String(value), "muted"];
  return <span className={`badge badge--${color}`}>{text}</span>;
}

/** Мітка маржі: зелена від 20 %, жовта від 10 %, червона нижче 10 %. */
export function MarginBadge({ percent }) {
  const v = Number(percent);
  const color = v >= 20 ? "ok" : v >= 10 ? "warn" : "bad";
  return <span className={`badge badge--${color}`}>{v.toFixed(1)}%</span>;
}
