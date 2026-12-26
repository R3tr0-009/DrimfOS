const http = require("http");
const fs = require("fs");
const path = require("path");

const port = Number(process.env.PORT || 38471);
const profileDir = process.env.DRIMF_PROFILE_DIR || process.cwd();
const accountFile = path.join(profileDir, "account.json");

function readAccount() {
  try {
    return JSON.parse(fs.readFileSync(accountFile, "utf8"));
  } catch {
    return { username: "", email: "", logged_in: false };
  }
}

function writeAccount(data) {
  fs.mkdirSync(profileDir, { recursive: true });
  fs.writeFileSync(accountFile, JSON.stringify(data, null, 2), "utf8");
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/api/account") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(readAccount()));
    return;
  }

  if (req.method === "POST" && req.url === "/api/login") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const next = {
          username: String(parsed.username || "").trim(),
          email: String(parsed.email || "").trim(),
          logged_in: Boolean(String(parsed.username || "").trim()),
        };
        writeAccount(next);
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(next));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "Invalid JSON" }));
      }
    });
    return;
  }

  const acc = readAccount();
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <title>Drimf Auth</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0b0d12; color: #f3f6fb; display: grid; place-items: center; height: 100vh; margin: 0; }
    form { width: 320px; display: flex; flex-direction: column; gap: 10px; background: #131722; padding: 20px; border-radius: 12px; border: 1px solid #252c3d; }
    input, button { padding: 10px; border-radius: 8px; border: 1px solid #252c3d; background: #0e1118; color: #f3f6fb; }
    button { background: #38bdf8; color: #05111a; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <form id="f">
    <h3>DrimfOS Аккаунт</h3>
    <input name="username" placeholder="Логин" value="${acc.username.replace(/"/g, "&quot;")}" />
    <input name="email" placeholder="Email" value="${acc.email.replace(/"/g, "&quot;")}" />
    <button type="submit">Войти</button>
    <div id="msg"></div>
  </form>
  <script>
    document.getElementById("f").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: fd.get("username"), email: fd.get("email") })
      });
      document.getElementById("msg").textContent = r.ok ? "Сохранено" : "Ошибка";
    };
  </script>
</body>
</html>`);
});

server.listen(port, "127.0.0.1");
