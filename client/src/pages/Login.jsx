import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    try {
      const user = await login(email, password);
      navigate(user.role === "driver" ? "/trips" : "/dashboard");
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="login">
      <form className="login__card" onSubmit={submit}>
        <div className="brand brand--big"><span className="brand__mark">SF</span> SprinterFlow</div>
        <p className="muted">Система управління вантажними перевезеннями</p>
        <label>Email<input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Пароль<input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn--primary btn--wide" type="submit">Увійти</button>
      </form>
    </section>
  );
}
