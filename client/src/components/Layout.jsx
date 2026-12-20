// Каркас сторінки: бічне меню за роллю, заголовок, область вмісту.
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { ROLE } from "../format.js";
import { PageProvider, usePage } from "./Page.jsx";

const NAV = {
  admin: [["/dashboard", "Головна"], ["/loads", "Вантажі"], ["/trips", "Рейси"], ["/drivers", "Водії"],
    ["/vehicles", "Фургони"], ["/brokers", "Брокери"], ["/reports", "Звіти"], ["/users", "Користувачі"]],
  dispatcher: [["/dashboard", "Головна"], ["/loads", "Вантажі"], ["/trips", "Рейси"], ["/drivers", "Водії"],
    ["/vehicles", "Фургони"], ["/brokers", "Брокери"], ["/reports", "Звіти"]],
  driver: [["/trips", "Мої рейси"]],
};

export default function Layout() {
  return <PageProvider><Shell /></PageProvider>;
}

function Shell() {
  const { user, logout } = useAuth();
  const { title, actions } = usePage();
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand"><span className="brand__mark">SF</span> SprinterFlow</div>
        <nav className="nav">
          {NAV[user.role].map(([to, text]) => <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "active" : "")}>{text}</NavLink>)}
        </nav>
        <div className="sidebar__user">
          <div className="sidebar__name">{user.full_name}</div>
          <div className="muted small">{ROLE[user.role]}</div>
          <button className="btn btn--ghost btn--small" onClick={logout}>Вийти</button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar"><h1>{title}</h1><div>{actions}</div></header>
        <div className="view"><Outlet /></div>
      </main>
    </div>
  );
}
