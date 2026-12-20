// Маршрутизація односторінкового застосунку з перевіркою ролі.
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Layout from "./components/Layout.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Loads from "./pages/Loads.jsx";
import LoadDetail from "./pages/LoadDetail.jsx";
import Trips from "./pages/Trips.jsx";
import TripDetail from "./pages/TripDetail.jsx";
import Drivers from "./pages/Drivers.jsx";
import Vehicles from "./pages/Vehicles.jsx";
import Brokers from "./pages/Brokers.jsx";
import Reports from "./pages/Reports.jsx";
import Users from "./pages/Users.jsx";

const STAFF = ["admin", "dispatcher"];

function Guard({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === "driver" ? "/trips" : "/dashboard"} replace />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  const home = user ? (user.role === "driver" ? "/trips" : "/dashboard") : "/login";
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
        <Route element={<Guard><Layout /></Guard>}>
          <Route path="/dashboard" element={<Guard roles={STAFF}><Dashboard /></Guard>} />
          <Route path="/loads" element={<Guard roles={STAFF}><Loads /></Guard>} />
          <Route path="/loads/:id" element={<Guard roles={STAFF}><LoadDetail /></Guard>} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/trips/:id" element={<TripDetail />} />
          <Route path="/drivers" element={<Guard roles={STAFF}><Drivers /></Guard>} />
          <Route path="/vehicles" element={<Guard roles={STAFF}><Vehicles /></Guard>} />
          <Route path="/brokers" element={<Guard roles={STAFF}><Brokers /></Guard>} />
          <Route path="/reports" element={<Guard roles={STAFF}><Reports /></Guard>} />
          <Route path="/users" element={<Guard roles={["admin"]}><Users /></Guard>} />
        </Route>
        <Route path="*" element={<Navigate to={home} replace />} />
      </Routes>
    </ToastProvider>
  );
}
