// Контекст автентифікації: поточний користувач, вхід і вихід.
import { createContext, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, session, setUnauthorizedHandler } from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(session.user());
  const navigate = useNavigate();

  useEffect(() => {
    setUnauthorizedHandler(() => { setUser(null); navigate("/login"); });
  }, [navigate]);

  const login = async (email, password) => {
    const data = await api.post("/api/auth/login", { email, password });
    session.save(data);
    setUser(data.user);
    return data.user;
  };
  const logout = () => { session.clear(); setUser(null); navigate("/login"); };

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
