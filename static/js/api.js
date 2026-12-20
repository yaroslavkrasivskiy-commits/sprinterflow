/* Клієнт REST API: зберігає токен і додає його до кожного запиту. */
const Api = (() => {
  const TOKEN_KEY = "sf_token";
  const USER_KEY = "sf_user";

  function token() { return localStorage.getItem(TOKEN_KEY); }
  function user() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
  }
  function saveSession(data) {
    localStorage.setItem(TOKEN_KEY, data.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  }
  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function request(method, path, body, isForm = false) {
    const headers = {};
    if (token()) headers["Authorization"] = "Bearer " + token();
    if (body && !isForm) headers["Content-Type"] = "application/json";
    const res = await fetch(path, {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    if (res.status === 401 && path !== "/api/auth/login") {
      clearSession();
      location.hash = "#/login";
      throw new Error("Сесія завершилась, увійдіть знову");
    }
    const type = res.headers.get("content-type") || "";
    const data = type.includes("application/json") ? await res.json() : await res.text();
    if (!res.ok) {
      let msg = data && data.detail ? data.detail : "Помилка " + res.status;
      if (Array.isArray(msg)) msg = msg.map((e) => e.msg.replace("Value error, ", "")).join("; ");
      throw new Error(msg);
    }
    return data;
  }

  return {
    token, user, saveSession, clearSession,
    get: (p) => request("GET", p),
    post: (p, b) => request("POST", p, b),
    put: (p, b) => request("PUT", p, b),
    patch: (p, b) => request("PATCH", p, b),
    upload: (p, form) => request("POST", p, form, true),
    async download(path, filename) {
      const res = await fetch(path, { headers: { Authorization: "Bearer " + token() } });
      if (!res.ok) throw new Error("Не вдалося завантажити файл");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    },
  };
})();
