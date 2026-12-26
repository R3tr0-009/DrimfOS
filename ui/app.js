const invoke = window.__TAURI__?.core?.invoke;
const getCurrentWindow = window.__TAURI__?.window?.getCurrentWindow;

const DEFAULT_BASE = [
  { title: "DrimfOS — Главная база", url: "drimf://home", note: "Локальная база заметок, ссылок и документов" },
  { title: "GitHub Actions — Сборка EXE", url: "https://github.com", note: "Репозиторий и артефакты сборки" },
  { title: "Tauri v2 Docs", url: "https://v2.tauri.app", note: "Документация по окнам, WebView и capabilities" },
];

const state = {
  theme: "dark",
  engine: "drimf",
  icon_preset: "drimf_pulse",
  auto_open_search_tabs: false,
  ai_endpoint: "http://127.0.0.1:11434/api/generate",
  tabs: [{ title: "DrimfOS Главная", url: "drimf://home", query: "" }],
  active_tab: 0,
  account: { username: "", email: "", logged_in: false },
  passwords: [],
  history: [],
  bookmarks: [...DEFAULT_BASE],
};

const aiMessages = [
  { role: "system", text: "Локальный провайдер не проверяется на старте. Если сервер выключен, покажу понятный статус вместо 10061." },
];

const els = {
  tabs: document.getElementById("tabs"),
  address: document.getElementById("address"),
  engine: document.getElementById("engine"),
  theme: document.getElementById("theme"),
  results: document.getElementById("results"),
  status: document.getElementById("status"),
  accountLabel: document.getElementById("account-label"),
  brandReveal: document.getElementById("brand-reveal"),
  drawer: document.getElementById("drawer"),
  drawerTitle: document.getElementById("drawer-title"),
  drawerBody: document.getElementById("drawer-body"),
  hwBtn: document.getElementById("btn-hw-overlay"),
  hwOverlay: document.getElementById("hw-overlay"),
  hwClose: document.getElementById("hw-close"),
};

let hwTimer = null;

function setStatus(text) {
  els.status.textContent = text;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function applyTheme(theme) {
  const allowed = ["dark", "light", "initials_d"];
  state.theme = allowed.includes(theme) ? theme : "dark";
  document.documentElement.dataset.theme = state.theme;
  els.theme.value = state.theme === "initials_d" ? "dark" : state.theme;
  els.brandReveal.classList.remove("visible");
  els.brandReveal.textContent =
    state.theme === "initials_d" ? "Д — DRIMF BROWSER" : "DRIMF BROWSER";
  setTimeout(() => els.brandReveal.classList.add("visible"), 3000);
}

async function openInsideDrimf(url, title = "DrimfOS") {
  if (!url || url.startsWith("drimf://")) {
    setStatus("Открыто внутри базы DrimfOS");
    return;
  }
  if (invoke) {
    try {
      await invoke("open_in_browser_window", { url, title });
      setStatus(`Открыто внутри DrimfOS: ${url}`);
      return;
    } catch (e) {
      setStatus(`Ошибка открытия: ${e}`);
      return;
    }
  }
  setStatus(`Недоступно вне приложения Tauri: ${url}`);
}

function recordHistory(url, title = url) {
  if (!url || url === "drimf://home") return;
  state.history.unshift({
    title,
    url,
    visited_at: new Date().toLocaleString("ru-RU"),
  });
  state.history = state.history.slice(0, 200);
}

function renderAddToBaseForm(prefillQuery = "") {
  const box = document.createElement("div");
  box.className = "drawer-form";
  box.innerHTML = `
    <input id="base-title" placeholder="Название записи в базе DrimfOS" value="${escapeHtml(prefillQuery)}" />
    <input id="base-url" placeholder="Ссылка (https://... или оставь пустым для заметки)" />
    <input id="base-note" placeholder="Заметка / теги" />
    <button id="base-add-btn" type="button">Добавить в базу DrimfOS</button>
  `;
  box.querySelector("#base-add-btn").onclick = async () => {
    const title = box.querySelector("#base-title").value.trim();
    const url = box.querySelector("#base-url").value.trim() || "drimf://note";
    const note = box.querySelector("#base-note").value.trim();
    if (!title && !note) {
      setStatus("Введите название или заметку для базы DrimfOS");
      return;
    }
    state.bookmarks.unshift({ title: title || note, url, note });
    await saveState("Запись добавлена в базу DrimfOS");
    renderLocalSearch(els.address.value);
  };
  return box;
}

function renderLocalSearch(query) {
  els.results.innerHTML = "";
  const q = (query || "").trim().toLowerCase();

  els.results.appendChild(renderAddToBaseForm(query));

  const hits = [];
  state.bookmarks.forEach((b) => {
    const hay = `${b.title || ""} ${b.url || ""} ${b.note || ""}`.toLowerCase();
    if (!q || hay.includes(q)) {
      hits.push({ kind: "DrimfOS", title: b.title || b.url, url: b.url, note: b.note || "" });
    }
  });
  if (q) {
    state.history.forEach((h) => {
      const hay = `${h.title || ""} ${h.url || ""}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({ kind: "История", title: h.title || h.url, url: h.url, note: h.visited_at || "" });
      }
    });
    state.passwords.forEach((p) => {
      const hay = `${p.site || ""} ${p.login || ""}`.toLowerCase();
      if (hay.includes(q)) {
        const siteUrl = p.site.startsWith("http") ? p.site : `https://${p.site}`;
        hits.push({ kind: "Пароль", title: `${p.site} (${p.login})`, url: siteUrl, note: "" });
      }
    });
  }

  if (!hits.length) {
    const empty = document.createElement("div");
    empty.className = "drawer-item";
    empty.textContent = q
      ? `В базе DrimfOS по запросу «${query}» ничего не найдено.`
      : "База DrimfOS пока пуста — добавь первую запись выше.";
    els.results.appendChild(empty);
    return;
  }

  hits.forEach((item) => {
    const row = document.createElement("div");
    row.className = "drawer-item";
    row.innerHTML = `<div><strong>[${escapeHtml(item.kind)}]</strong> ${escapeHtml(item.title)}${item.note ? `<br><small>${escapeHtml(item.note)}</small>` : ""}</div>`;
    if (item.url && !item.url.startsWith("drimf://")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Открыть";
      btn.onclick = () => openInsideDrimf(item.url, item.title);
      row.appendChild(btn);
    }
    els.results.appendChild(row);
  });
}

function renderTabs() {
  els.tabs.innerHTML = "";
  state.tabs.forEach((tab, idx) => {
    const wrap = document.createElement("div");
    wrap.className = `tab ${idx === state.active_tab ? "active" : ""}`;
    wrap.onclick = () => {
      state.active_tab = idx;
      syncActiveTab();
    };
    const label = document.createElement("span");
    label.textContent = tab.title || "Вкладка";
    wrap.appendChild(label);

    if (state.tabs.length > 1) {
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.textContent = "✕";
      closeBtn.style.padding = "0 4px";
      closeBtn.style.border = "0";
      closeBtn.style.background = "transparent";
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        state.tabs.splice(idx, 1);
        state.active_tab = Math.max(0, Math.min(state.active_tab, state.tabs.length - 1));
        syncActiveTab();
      };
      wrap.appendChild(closeBtn);
    }

    els.tabs.appendChild(wrap);
  });
}

function syncActiveTab() {
  const cur = state.tabs[state.active_tab] || state.tabs[0];
  els.address.value = cur.query || (cur.url === "drimf://home" ? "" : cur.url);
  renderTabs();
  renderLocalSearch(cur.query || "");
}

async function saveState(toast = "Сохранено") {
  localStorage.setItem("drimf_state_fallback", JSON.stringify(state));
  if (invoke) {
    try {
      await invoke("save_all", { next: state });
    } catch (e) {
      setStatus(`Сохранено локально (ошибка диска: ${e})`);
      return;
    }
  }
  setStatus(toast);
}

async function handleGo() {
  const raw = els.address.value.trim();
  if (!raw) {
    state.tabs[state.active_tab] = { title: "DrimfOS Главная", url: "drimf://home", query: "" };
    syncActiveTab();
    return;
  }

  state.engine = "drimf";
  state.tabs[state.active_tab] = { title: `DrimfOS: ${raw}`, url: "drimf://search", query: raw };
  recordHistory("drimf://search", `DrimfOS: ${raw}`);
  syncActiveTab();
  await saveState(`Поиск в базе DrimfOS: ${raw}`);
}

async function sendAiPrompt(prompt) {
  const endpoint = (state.ai_endpoint || "").trim();
  if (!endpoint) return "Не указан адрес провайдера Drimf AI.";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, stream: false }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) return `Провайдер вернул HTTP ${res.status}.`;
    try {
      const data = JSON.parse(text);
      return data.response || data.reply || text;
    } catch {
      return text;
    }
  } catch (err) {
    const msg = String(err?.cause?.code || err?.message || err);
    if (msg.includes("10061") || msg.includes("ECONNREFUSED") || msg.includes("Failed to fetch")) {
      return `Локальный сервер AI не запущен (${endpoint}).`;
    }
    return `Ошибка запроса к AI: ${msg}`;
  } finally {
    clearTimeout(timeout);
  }
}

function openDrawer(mode) {
  els.drawer.classList.remove("hidden");
  els.drawerBody.innerHTML = "";

  if (mode === "bookmarks") {
    els.drawerTitle.textContent = "База DrimfOS";
    if (!state.bookmarks.length) {
      els.drawerBody.innerHTML = "<div class='drawer-item'>Записей пока нет</div>";
      return;
    }
    state.bookmarks.forEach((bm, i) => {
      const row = document.createElement("div");
      row.className = "drawer-item";
      row.innerHTML = `<span>${escapeHtml(bm.title || bm.url)}</span>`;
      if (bm.url && !bm.url.startsWith("drimf://")) {
        const openBtn = document.createElement("button");
        openBtn.textContent = "Открыть";
        openBtn.onclick = () => openInsideDrimf(bm.url, bm.title || bm.url);
        row.appendChild(openBtn);
      }
      const delBtn = document.createElement("button");
      delBtn.textContent = "✕";
      delBtn.onclick = () => {
        state.bookmarks.splice(i, 1);
        openDrawer("bookmarks");
        renderLocalSearch(els.address.value);
      };
      row.appendChild(delBtn);
      els.drawerBody.appendChild(row);
    });
  }

  if (mode === "history") {
    els.drawerTitle.textContent = "История";
    const clearBtn = document.createElement("button");
    clearBtn.textContent = "Очистить историю";
    clearBtn.onclick = () => {
      state.history = [];
      openDrawer("history");
    };
    els.drawerBody.appendChild(clearBtn);

    state.history.forEach((item) => {
      const row = document.createElement("div");
      row.className = "drawer-item";
      row.innerHTML = `<div><div>${escapeHtml(item.title)}</div><small>${escapeHtml(item.visited_at)}</small></div>`;
      if (item.url && !item.url.startsWith("drimf://")) {
        const openBtn = document.createElement("button");
        openBtn.textContent = "Открыть";
        openBtn.onclick = () => openInsideDrimf(item.url, item.title);
        row.appendChild(openBtn);
      }
      els.drawerBody.appendChild(row);
    });
  }

  if (mode === "passwords") {
    els.drawerTitle.textContent = "Менеджер паролей";
    const form = document.createElement("div");
    form.className = "drawer-form";
    form.innerHTML = `
      <input id="pw-site" placeholder="Сайт" />
      <input id="pw-login" placeholder="Логин" />
      <input id="pw-secret" type="password" placeholder="Пароль" />
      <button id="pw-save" type="button">Сохранить пароль</button>
    `;
    els.drawerBody.appendChild(form);

    form.querySelector("#pw-save").onclick = () => {
      const site = form.querySelector("#pw-site").value.trim();
      const login = form.querySelector("#pw-login").value.trim();
      const secret = form.querySelector("#pw-secret").value;
      if (!site || !login) return;
      state.passwords = state.passwords.filter((p) => !(p.site === site && p.login === login));
      state.passwords.unshift({ site, login, secret });
      openDrawer("passwords");
    };

    state.passwords.forEach((p, i) => {
      const row = document.createElement("div");
      row.className = "drawer-item";
      row.innerHTML = `<div><strong>${escapeHtml(p.site)}</strong><div>${escapeHtml(p.login)}</div></div>`;
      const copyBtn = document.createElement("button");
      copyBtn.textContent = "Коп.";
      copyBtn.onclick = async () => {
        await navigator.clipboard?.writeText(p.secret).catch(() => {});
        setStatus(`Пароль для ${p.site} скопирован`);
      };
      const delBtn = document.createElement("button");
      delBtn.textContent = "✕";
      delBtn.onclick = () => {
        state.passwords.splice(i, 1);
        openDrawer("passwords");
      };
      row.append(copyBtn, delBtn);
      els.drawerBody.appendChild(row);
    });
  }

  if (mode === "ai") {
    els.drawerTitle.textContent = "Drimf AI";
    const endpointInput = document.createElement("input");
    endpointInput.value = state.ai_endpoint || "";
    endpointInput.placeholder = "http://127.0.0.1:11434/api/generate";
    endpointInput.onchange = () => { state.ai_endpoint = endpointInput.value.trim(); };

    const log = document.createElement("div");
    log.className = "ai-log";
    aiMessages.forEach((m) => {
      const box = document.createElement("div");
      box.className = "ai-msg";
      box.textContent = `${m.role === "user" ? "Вы" : "Drimf AI"}: ${m.text}`;
      log.appendChild(box);
    });

    const form = document.createElement("form");
    form.className = "drawer-form";
    form.innerHTML = `
      <input id="ai-prompt" placeholder="Спроси Drimf AI..." required />
      <button type="submit">Отправить</button>
    `;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const input = form.querySelector("#ai-prompt");
      const q = input.value.trim();
      if (!q) return;
      input.value = "";
      aiMessages.push({ role: "user", text: q });
      aiMessages.push({ role: "assistant", text: "Проверяю подключение..." });
      openDrawer("ai");
      const reply = await sendAiPrompt(q);
      aiMessages[aiMessages.length - 1] = { role: "assistant", text: reply };
      openDrawer("ai");
    };

    els.drawerBody.append(endpointInput, log, form);
  }
}

async function refreshHwStats() {
  if (!invoke) return;
  try {
    const stats = await invoke("get_system_stats");
    document.getElementById("stat-cpu").textContent = stats.cpu ?? "—";
    document.getElementById("stat-gpu").textContent = stats.gpu ?? "—";
    document.getElementById("stat-ram").textContent = stats.ram ?? "—";
  } catch {}
}

function setHwOverlay(open) {
  els.hwOverlay.classList.toggle("hidden", !open);
  els.hwBtn.classList.toggle("active", open);
  clearInterval(hwTimer);
  hwTimer = null;
  if (open) {
    refreshHwStats();
    hwTimer = setInterval(refreshHwStats, 2000);
  }
}

function bindWindowControls() {
  const win = getCurrentWindow ? getCurrentWindow() : null;
  document.getElementById("win-min").onclick = async () => {
    if (invoke) await invoke("win_minimize");
    else win?.minimize();
  };
  document.getElementById("win-max").onclick = async () => {
    if (invoke) await invoke("win_toggle_maximize");
    else win?.toggleMaximize();
  };
  document.getElementById("win-close").onclick = async () => {
    try { await saveState("Сохранено при выходе"); } catch {}
    if (invoke) await invoke("win_close");
    else win?.close();
  };
}

async function loadState() {
  let loaded = null;
  if (invoke) {
    try { loaded = await invoke("get_state"); } catch {}
  }
  if (!loaded) {
    try { loaded = JSON.parse(localStorage.getItem("drimf_state_fallback") || "null"); } catch {}
  }
  if (loaded && Array.isArray(loaded.tabs) && loaded.tabs.length) {
    Object.assign(state, loaded);
  }
  state.engine = "drimf";
  if (!Array.isArray(state.bookmarks) || !state.bookmarks.length) {
    state.bookmarks = [...DEFAULT_BASE];
  }
  state.active_tab = Math.min(state.active_tab || 0, state.tabs.length - 1);
  els.engine.value = "drimf";
  applyTheme(state.theme || "dark");
  els.accountLabel.textContent = state.account?.logged_in
    ? `Аккаунт: ${state.account.username}`
    : "Не выполнен вход";
  syncActiveTab();
}

document.getElementById("btn-new-tab").onclick = () => {
  state.tabs.push({ title: "DrimfOS Главная", url: "drimf://home", query: "" });
  state.active_tab = state.tabs.length - 1;
  syncActiveTab();
};

document.getElementById("btn-go").onclick = handleGo;
els.address.onkeydown = (e) => { if (e.key === "Enter") handleGo(); };
els.engine.onchange = () => {
  state.engine = "drimf";
  renderLocalSearch(els.address.value);
};
els.theme.onchange = () => { applyTheme(els.theme.value); };
document.getElementById("btn-save").onclick = () => saveState("Состояние сохранено");

document.getElementById("btn-bookmark-add").onclick = () => {
  const cur = state.tabs[state.active_tab];
  const title = (cur?.query || els.address.value || "").trim();
  if (!title) {
    setStatus("Введите запрос или название для добавления в базу DrimfOS");
    return;
  }
  state.bookmarks.unshift({ title, url: "drimf://note", note: "Добавлено из строки поиска" });
  setStatus("Добавлено в базу DrimfOS");
  renderLocalSearch(els.address.value);
};

document.getElementById("btn-bookmarks").onclick = () => openDrawer("bookmarks");
document.getElementById("btn-history").onclick = () => openDrawer("history");
document.getElementById("btn-passwords").onclick = () => openDrawer("passwords");
document.getElementById("btn-ai").onclick = () => openDrawer("ai");
document.getElementById("drawer-close").onclick = () => els.drawer.classList.add("hidden");

document.getElementById("btn-auth").onclick = async () => {
  const authUrl = invoke ? await invoke("get_auth_url") : "http://127.0.0.1:38471";
  await openInsideDrimf(authUrl, "Drimf Auth");
};

els.hwBtn.onclick = () => setHwOverlay(els.hwOverlay.classList.contains("hidden"));
els.hwClose.onclick = () => setHwOverlay(false);

bindWindowControls();
loadState();
