// Dr. Karine Megerdoomian — Self-Service Admin Portal Controller
(function () {
  "use strict";

  // ==================== STATE ====================
  let BASELINE = null;
  let OVERRIDES = {};
  let MERGED = null;
  let USER = null;
  let OVERVIEW = null;
  let MEDIA_ITEMS = [];
  let INBOX_ITEMS = [];
  let AUDIT_ENTRIES = [];
  let ACTIVE_TAB = "overview";

  // Filter state
  let eventSearch = "";
  let eventFilter = "all"; // all | upcoming | past
  let workMode = "works"; // works | essays
  let workSearch = "";
  let workTypeFilter = "ALL";
  let inboxStatusFilter = "all"; // all | unread | replied | archived
  let inboxKindFilter = "all"; // all | contact | booking
  let selectedInboxKey = null;

  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  function todayIso() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  }

  function fmtDateTime(iso) {
    if (!iso) return "Never";
    try {
      return new Date(iso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch (_) {
      return iso;
    }
  }

  function deepMerge(base, over) {
    if (!over || typeof over !== "object" || Array.isArray(over)) {
      return over !== undefined ? clone(over) : clone(base);
    }
    if (!base || typeof base !== "object" || Array.isArray(base)) {
      return clone(over);
    }
    const out = clone(base);
    for (const k of Object.keys(over)) {
      if (over[k] === undefined) continue;
      if (
        over[k] &&
        typeof over[k] === "object" &&
        !Array.isArray(over[k]) &&
        out[k] &&
        typeof out[k] === "object" &&
        !Array.isArray(out[k])
      ) {
        out[k] = deepMerge(out[k], over[k]);
      } else {
        out[k] = clone(over[k]);
      }
    }
    return out;
  }

function parseEventDisplayDate(value) {
    const text = String(value || "").trim().toLowerCase()
      .replace(/^(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat),?\s+/, "");
    let year, month, day;
    let m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const monthRe = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)";
    if (m) {
      year = Number(m[1]); month = Number(m[2]); day = Number(m[3]);
    } else {
      m = text.match(new RegExp("^(\\d{1,2})(?:st|nd|rd|th)?\\s+" + monthRe + "\\.?,?\\s+(\\d{4})$"));
      if (m) {
        day = Number(m[1]); month = months.indexOf(m[2].slice(0, 3)) + 1; year = Number(m[3]);
      } else {
        m = text.match(new RegExp("^" + monthRe + "\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+)(\\d{4})$"));
        if (m) {
          month = months.indexOf(m[1].slice(0, 3)) + 1; day = Number(m[2]); year = Number(m[3]);
        }
      }
    }
    if (!year || !month || !day) return "";
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return "";
    return String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function reconcileLegacyEvent(ev) {
    if (!ev || typeof ev !== "object" || ev.dateVersion >= 2) return ev;
    const m = /^ev-(\d{13})$/.exec(String(ev.id || ""));
    if (!m) return ev;
    const displayed = parseEventDisplayDate(ev.dateDisplay);
    const defaultDate = new Date(Number(m[1])).toISOString().slice(0, 10);
    // Older forms prefilled today's date, while allowing a different date to be typed as the display date.
    if (displayed && displayed !== ev.date && ev.date === defaultDate) {
      return Object.assign({}, ev, { date: displayed, status: displayed >= new Date().toISOString().slice(0, 10) ? "upcoming" : "past" });
    }
    return ev;
  }

  function rebuildMerged() {
    MERGED = deepMerge(BASELINE || {}, OVERRIDES || {});
    if (Array.isArray(MERGED.events)) MERGED.events = MERGED.events.map(reconcileLegacyEvent);
    updateNavBadges();
  }

  // ==================== TOASTS & MODAL ====================
  function toast(message, kind = "info") {
    const region = document.getElementById("toastRegion");
    if (!region) return;
    const el = document.createElement("div");
    el.className = "toast" + (kind === "success" ? " is-success" : kind === "error" ? " is-error" : "");
    el.textContent = message;
    region.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  const modalBackdrop = document.getElementById("modalBackdrop");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  function openModal(title, html, onMount) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modalBackdrop.hidden = false;
    if (typeof onMount === "function") onMount(modalBody);
  }

  function closeModal() {
    modalBackdrop.hidden = true;
    modalBody.innerHTML = "";
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener("click", closeModal);
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modalBackdrop.hidden) closeModal();
  });

  function confirmAction(title, message, confirmLabel, onConfirm) {
    openModal(
      title,
      '<div class="stack-md">' +
        "<p style='margin:0'>" + esc(message) + "</p>" +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button class="btn btn-ghost" type="button" id="confirmCancelBtn">Cancel</button>' +
          '<button class="btn btn-danger" type="button" id="confirmOkBtn">' + esc(confirmLabel || "Confirm") + "</button>" +
        "</div>" +
      "</div>",
      (body) => {
        body.querySelector("#confirmCancelBtn").addEventListener("click", closeModal);
        body.querySelector("#confirmOkBtn").addEventListener("click", async () => {
          closeModal();
          await onConfirm();
        });
      }
    );
  }

  // ==================== API WRAPPER ====================
  async function api(path, options = {}) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
      ...options,
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (res.ok && /^\/api\/admin\/(content|restore|reset|media\/)/.test(path) && options.method && options.method !== "GET") {
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const channel = new BroadcastChannel("km-site-content");
          channel.postMessage({ type: "changed" });
          channel.close();
        }
        localStorage.setItem("km_site_content_changed", String(Date.now()) + ":" + Math.random());
      } catch (_) {}
    }
    if (res.status === 401 && !path.endsWith("/login") && !path.endsWith("/auth-status")) {
      USER = null;
      showView("login");
      toast("Your session expired. Please sign in again.", "error");
      throw new Error("Unauthorized");
    }
    if (!res.ok) {
      throw new Error(data.error || "Request failed (" + res.status + ")");
    }
    return data;
  }

  async function saveContent(patch, auditAction, auditTarget) {
    const data = await api("/api/admin/content", {
      method: "PUT",
      body: JSON.stringify({ content: patch, auditAction, auditTarget }),
    });
    OVERRIDES = data.content || {};
    if (OVERVIEW) {
      OVERVIEW.updatedAt = data.updatedAt;
      OVERVIEW.updatedBy = data.updatedBy;
      OVERVIEW.hasOverrides = Object.keys(OVERRIDES).length > 0;
    }
    rebuildMerged();
    toast("Saved and live on the website.", "success");
    return data;
  }

  // ==================== THEME ====================
  let savedTheme = null;
  try { savedTheme = localStorage.getItem("km_theme_v2"); } catch (_) {}
  if (savedTheme === "dark") document.documentElement.setAttribute("data-theme", "dark");
  const adminThemeBtn = document.getElementById("adminThemeBtn");
  if (adminThemeBtn) {
    adminThemeBtn.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", "dark");
      try { localStorage.setItem("km_theme_v2", isDark ? "light" : "dark"); } catch (_) {}
    });
  }

  // ==================== VIEWS & AUTH ====================
  function showView(name) {
    document.getElementById("authLoading").hidden = name !== "loading";
    document.getElementById("setupView").hidden = name !== "setup";
    document.getElementById("loginView").hidden = name !== "login";
    document.getElementById("dashboardView").hidden = name !== "dashboard";
  }

  // Password strength meter on setup
  const setupPwInput = document.getElementById("setupPassword");
  const setupPwBar = document.getElementById("setupPwBar");
  if (setupPwInput && setupPwBar) {
    setupPwInput.addEventListener("input", () => {
      const v = setupPwInput.value || "";
      let score = 0;
      if (v.length >= 10) score += 35;
      if (v.length >= 14) score += 20;
      if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score += 20;
      if (/\d/.test(v)) score += 12;
      if (/[^A-Za-z0-9]/.test(v)) score += 13;
      setupPwBar.style.width = Math.min(100, score) + "%";
      setupPwBar.style.background = score >= 75 ? "var(--sage)" : score >= 45 ? "var(--accent)" : "var(--warm)";
    });
  }

  // Setup Form
  const setupForm = document.getElementById("setupForm");
  if (setupForm) {
    setupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("setupError");
      const btn = document.getElementById("setupSubmitBtn");
      errEl.hidden = true;
      btn.disabled = true;
      try {
        const res = await api("/api/admin/setup", {
          method: "POST",
          body: JSON.stringify({
            name: document.getElementById("setupName").value.trim(),
            email: document.getElementById("setupEmail").value.trim(),
            password: document.getElementById("setupPassword").value,
            confirmPassword: document.getElementById("setupConfirm").value,
          }),
        });
        USER = res.user;
        await bootDashboard();
        toast("Admin account created. Welcome!", "success");
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Login Form
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("loginError");
      const btn = document.getElementById("loginSubmitBtn");
      errEl.hidden = true;
      btn.disabled = true;
      try {
        const res = await api("/api/admin/login", {
          method: "POST",
          body: JSON.stringify({
            email: document.getElementById("loginEmail").value.trim(),
            password: document.getElementById("loginPassword").value,
          }),
        });
        USER = res.user;
        document.getElementById("loginPassword").value = "";
        await bootDashboard();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Account Menu
  const accountMenuBtn = document.getElementById("accountMenuBtn");
  const accountMenu = document.getElementById("accountMenu");
  if (accountMenuBtn && accountMenu) {
    accountMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = accountMenu.hidden;
      accountMenu.hidden = !willOpen;
      accountMenuBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    document.addEventListener("click", () => {
      accountMenu.hidden = true;
      accountMenuBtn.setAttribute("aria-expanded", "false");
    });
  }

  document.getElementById("logoutBtn").addEventListener("click", async () => {
    try { await api("/api/admin/logout", { method: "POST" }); } catch (_) {}
    USER = null;
    showView("login");
    toast("Signed out.");
  });

  document.getElementById("logoutAllBtn").addEventListener("click", () => {
    confirmAction(
      "Sign Out All Devices",
      "This immediately invalidates all active admin sessions on every phone, tablet, and computer. You will need to sign in again.",
      "Sign Out Everywhere",
      async () => {
        await api("/api/admin/logout-all", { method: "POST" });
        USER = null;
        showView("login");
        toast("Signed out of all devices.", "success");
      }
    );
  });

  document.getElementById("openChangePwBtn").addEventListener("click", () => {
    openModal(
      "Change Admin Password",
      '<form id="changePwForm" class="stack-md">' +
        '<div class="field"><label for="cpCurrent">Current Password</label><input id="cpCurrent" type="password" required autocomplete="current-password" /></div>' +
        '<div class="field"><label for="cpNew">New Password <span class="hint">(min 10 chars)</span></label><input id="cpNew" type="password" required minlength="10" autocomplete="new-password" /></div>' +
        '<div class="field"><label for="cpConfirm">Confirm New Password</label><input id="cpConfirm" type="password" required minlength="10" autocomplete="new-password" /></div>' +
        '<div class="form-error" id="cpErr" hidden></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button class="btn btn-ghost" type="button" id="cpCancel">Cancel</button>' +
          '<button class="btn btn-primary" type="submit">Update Password</button>' +
        "</div>" +
      "</form>",
      (body) => {
        body.querySelector("#cpCancel").addEventListener("click", closeModal);
        body.querySelector("#changePwForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          const err = body.querySelector("#cpErr");
          err.hidden = true;
          try {
            await api("/api/admin/change-password", {
              method: "POST",
              body: JSON.stringify({
                currentPassword: body.querySelector("#cpCurrent").value,
                newPassword: body.querySelector("#cpNew").value,
                confirmPassword: body.querySelector("#cpConfirm").value,
              }),
            });
            closeModal();
            toast("Password updated and all other sessions signed out.", "success");
          } catch (ex) {
            err.textContent = ex.message;
            err.hidden = false;
          }
        });
      }
    );
  });

  // ==================== NAVIGATION ====================
  document.querySelectorAll("#sidebarNav .nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchTab(btn.getAttribute("data-tab"));
    });
  });

  function switchTab(tab) {
    ACTIVE_TAB = tab;
    document.querySelectorAll("#sidebarNav .nav-item").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-tab") === tab);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-panel") !== tab;
    });
    renderActiveTab();
  }

  function updateNavBadges() {
    if (!MERGED) return;
    const evEl = document.getElementById("navEventsCount");
    const wkEl = document.getElementById("navWorksCount");
    const mdEl = document.getElementById("navMediaCount");
    const ibEl = document.getElementById("navInboxBadge");
    if (evEl) evEl.textContent = String((MERGED.events || []).length);
    if (wkEl) wkEl.textContent = String((MERGED.works || []).length + (MERGED.essays || []).length);
    if (mdEl) mdEl.textContent = String(MEDIA_ITEMS.length);
    const unread = INBOX_ITEMS.filter((i) => !i.status || i.status === "unread").length;
    if (ibEl) {
      ibEl.textContent = String(unread);
      ibEl.hidden = unread === 0;
    }
  }

  function countActiveFlags() {
    const f = (MERGED && MERGED.flags) || {};
    const topKeys = ["announcementBanner", "overviewVideo", "unifiedSearch", "eventsCalendar", "researchArchive", "contactForm", "bookingForm"];
    const secKeys = Object.keys(f.sections || {});
    let active = 0;
    let total = topKeys.length + secKeys.length;
    for (const k of topKeys) if (f[k]) active++;
    for (const k of secKeys) if (f.sections[k]) active++;
    return { active, total };
  }

  // ==================== TAB 1: OVERVIEW ====================
  function renderOverview() {
    const el = document.getElementById("tab-overview");
    const events = MERGED.events || [];
    const today = todayIso();
    const upcomingCount = events.filter((e) => (e.date && e.date >= today) || e.status === "upcoming").length;
    const worksCount = (MERGED.works || []).length;
    const essaysCount = (MERGED.essays || []).length;
    const unreadCount = INBOX_ITEMS.filter((i) => !i.status || i.status === "unread").length;
    const { active: activeFlags, total: totalFlags } = countActiveFlags();
    const recent = (AUDIT_ENTRIES || []).slice(0, 6);

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Welcome, ' + esc(USER ? USER.name : "Admin") + '</h1>' +
        '<p>Manage events, publications, site copy, photos, sections, and incoming inquiries—live changes publish in seconds.</p></div>' +
        '<div class="panel-actions">' +
          '<button class="btn btn-primary btn-sm" type="button" id="ovAddEventBtn">+ Add Event</button>' +
          '<button class="btn btn-secondary btn-sm" type="button" id="ovAddWorkBtn">+ Add Work</button>' +
          '<a class="btn btn-ghost btn-sm" href="/" target="_blank" rel="noopener">View Live Site &#8599;</a>' +
        "</div>" +
      "</div>" +
      '<div class="stats-grid">' +
        '<div class="stat-card is-accent"><div class="stat-label">Speaking &amp; Events</div><div class="stat-num mono">' + events.length + '</div><div class="stat-sub">' + upcomingCount + ' upcoming · ' + Math.max(0, events.length - upcomingCount) + ' past</div></div>' +
        '<div class="stat-card"><div class="stat-label">Works &amp; Essays</div><div class="stat-num mono">' + (worksCount + essaysCount) + '</div><div class="stat-sub">' + worksCount + ' works · ' + essaysCount + ' essays</div></div>' +
        '<div class="stat-card ' + (unreadCount > 0 ? "is-warm" : "is-sage") + '"><div class="stat-label">Unread Inbox</div><div class="stat-num mono">' + unreadCount + '</div><div class="stat-sub">' + INBOX_ITEMS.length + ' total inquiries</div></div>' +
        '<div class="stat-card is-sage"><div class="stat-label">Active Feature Flags</div><div class="stat-num mono">' + activeFlags + '/' + totalFlags + '</div><div class="stat-sub">Sections &amp; modules on</div></div>' +
        '<div class="stat-card"><div class="stat-label">Custom Media</div><div class="stat-num mono">' + MEDIA_ITEMS.length + '</div><div class="stat-sub">Uploaded images in KV</div></div>' +
      "</div>" +
      '<div class="form-grid-2">' +
        '<div class="card">' +
          '<div class="card-head"><h2>Site Status</h2><span class="pill-mini ' + (OVERVIEW && OVERVIEW.hasOverrides ? "is-sage" : "is-muted") + '">' + (OVERVIEW && OVERVIEW.hasOverrides ? "Live Overrides Active" : "Original Baseline") + '</span></div>' +
          '<p class="muted" style="margin:0 0 12px;font-size:0.88rem;">Last updated: <strong style="color:var(--ink);">' + esc(fmtDateTime(OVERVIEW && OVERVIEW.updatedAt)) + '</strong>' + (OVERVIEW && OVERVIEW.updatedBy ? " by " + esc(OVERVIEW.updatedBy) : "") + "</p>" +
          '<div class="panel-actions">' +
            '<a class="btn btn-secondary btn-sm" href="/" target="_blank" rel="noopener">Open Live Website &#8599;</a>' +
            '<a class="btn btn-ghost btn-sm" href="/?preview=visitor" target="_blank" rel="noopener">Preview as Visitor</a>' +
            '<button class="btn btn-ghost btn-sm" type="button" id="ovInboxBtn">Open Inbox (' + unreadCount + ' unread)</button>' +
          "</div>" +
        "</div>" +
        '<div class="card">' +
          '<div class="card-head"><h2>Recent Admin Activity</h2><button class="btn btn-ghost btn-sm" type="button" id="ovFullAuditBtn">View Full Log</button></div>' +
          (recent.length === 0
            ? '<p class="muted" style="margin:0;font-size:0.88rem;">No activity logged yet.</p>'
            : '<div class="stack-sm">' +
                recent.map((a) =>
                  '<div style="display:flex;justify-content:space-between;gap:10px;font-size:0.84rem;border-bottom:1px solid var(--border);padding-bottom:6px;">' +
                    '<div><strong style="color:var(--ink);">' + esc(a.action) + '</strong> <span class="muted">' + esc(a.target) + '</span></div>' +
                    '<span class="mono muted" style="font-size:0.75rem;white-space:nowrap;">' + esc(fmtDateTime(a.at)) + "</span>" +
                  "</div>"
                ).join("") +
              "</div>") +
        "</div>" +
      "</div>";

    el.querySelector("#ovAddEventBtn").addEventListener("click", () => openEventEditor(null));
    el.querySelector("#ovAddWorkBtn").addEventListener("click", () => openWorkEditor(null));
    el.querySelector("#ovInboxBtn").addEventListener("click", () => switchTab("inbox"));
    el.querySelector("#ovFullAuditBtn").addEventListener("click", () => switchTab("safety"));
  }

  // ==================== TAB 2: EVENTS ====================
  function renderEventsTab() {
    const el = document.getElementById("tab-events");
    const today = todayIso();
    const all = (MERGED.events || []).slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    const filtered = all.filter((ev) => {
      const isUp = (ev.date && ev.date >= today) || ev.status === "upcoming";
      if (eventFilter === "upcoming" && !isUp) return false;
      if (eventFilter === "past" && isUp) return false;
      if (eventSearch) {
        const hay = [ev.title, ev.venue, ev.category, ev.role, ev.description, ev.date].join(" ").toLowerCase();
        if (!hay.includes(eventSearch.toLowerCase())) return false;
      }
      return true;
    });

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Speaking, Media &amp; Events</h1><p>Add, edit, duplicate, or remove talks, panels, podcasts, and appearances. The live site automatically shows the next 3 upcoming dates and rolls older ones into Past Events.</p></div>' +
        '<div class="panel-actions"><button class="btn btn-primary" type="button" id="addEventBtn">+ Add Event</button></div>' +
      "</div>" +
      '<div class="toolbar">' +
        '<input type="search" id="evSearchInput" value="' + esc(eventSearch) + '" placeholder="Search events by title, venue, category…" />' +
        '<div class="pill-bar">' +
          '<button class="pill ' + (eventFilter === "all" ? "is-active" : "") + '" data-evf="all" type="button">All (' + all.length + ')</button>' +
          '<button class="pill ' + (eventFilter === "upcoming" ? "is-active" : "") + '" data-evf="upcoming" type="button">Upcoming</button>' +
          '<button class="pill ' + (eventFilter === "past" ? "is-active" : "") + '" data-evf="past" type="button">Past</button>' +
        "</div>" +
      "</div>" +
      '<div class="item-list">' +
        (filtered.length === 0
          ? '<div class="card"><p class="muted" style="margin:0;">No matching events found.</p></div>'
          : filtered.map((ev) => {
              const isUp = (ev.date && ev.date >= today) || ev.status === "upcoming";
              return (
                '<div class="item-row">' +
                  '<div class="item-row-main">' +
                    '<div class="item-row-meta">' +
                      '<span class="pill-mini ' + (isUp ? "is-sage" : "is-muted") + '">' + (isUp ? "Upcoming" : "Past") + '</span>' +
                      '<span class="mono">' + esc(ev.date || "No date") + '</span>' +
                      (ev.category ? '<span class="pill-mini">' + esc(ev.category) + '</span>' : "") +
                      (ev.featured ? '<span class="pill-mini is-warm">Featured</span>' : "") +
                    "</div>" +
                    '<h3 class="item-row-title">' + esc(ev.title) + '</h3>' +
                    '<p class="item-row-desc">' + esc(ev.venue || "") + (ev.description ? " — " + esc(ev.description.slice(0, 140)) + (ev.description.length > 140 ? "…" : "") : "") + "</p>" +
                  "</div>" +
                  '<div class="item-row-actions">' +
                    '<button class="btn btn-secondary btn-sm" type="button" data-ev-edit="' + esc(ev.id) + '">Edit</button>' +
                    '<button class="btn btn-ghost btn-sm" type="button" data-ev-dup="' + esc(ev.id) + '">Duplicate</button>' +
                    '<button class="btn btn-danger btn-sm" type="button" data-ev-del="' + esc(ev.id) + '">Delete</button>' +
                  "</div>" +
                "</div>"
              );
            }).join("")) +
      "</div>";

    el.querySelector("#addEventBtn").addEventListener("click", () => openEventEditor(null));
    el.querySelector("#evSearchInput").addEventListener("input", (e) => {
      eventSearch = e.target.value;
      renderEventsTab();
    });
    el.querySelectorAll("[data-evf]").forEach((b) => {
      b.addEventListener("click", () => {
        eventFilter = b.getAttribute("data-evf");
        renderEventsTab();
      });
    });
    el.querySelectorAll("[data-ev-edit]").forEach((b) => {
      b.addEventListener("click", () => {
        const found = (MERGED.events || []).find((x) => x.id === b.getAttribute("data-ev-edit"));
        if (found) openEventEditor(found);
      });
    });
    el.querySelectorAll("[data-ev-dup]").forEach((b) => {
      b.addEventListener("click", async () => {
        const found = (MERGED.events || []).find((x) => x.id === b.getAttribute("data-ev-dup"));
        if (!found) return;
        const copy = { ...clone(found), id: "ev-" + Date.now(), title: found.title + " (Copy)" };
        const next = [copy, ...(MERGED.events || [])];
        await saveContent({ events: next }, "events.duplicate", copy.title);
        renderEventsTab();
      });
    });
    el.querySelectorAll("[data-ev-del]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.getAttribute("data-ev-del");
        const found = (MERGED.events || []).find((x) => x.id === id);
        if (!found) return;
        confirmAction("Delete Event", 'Remove "' + found.title + '" from your events list?', "Delete Event", async () => {
          const next = (MERGED.events || []).filter((x) => x.id !== id);
          await saveContent({ events: next }, "events.delete", found.title);
          renderEventsTab();
        });
      });
    });
  }

  function mediaOptionsHtml(currentVal) {
    let html = '<option value="">— Keep current or enter URL below —</option>';
    for (const m of MEDIA_ITEMS) {
      html += '<option value="' + esc(m.url) + '"' + (currentVal === m.url ? " selected" : "") + ">" + esc(m.filename) + "</option>";
    }
    return html;
  }


  function imageEditorHtml(prefix, item, label) {
    const current = item.imageUrl !== undefined ? item.imageUrl : (item.image || "");
    const inlineLabel = label || "Image";
    return (
      '<div class="field full image-editor" id="' + prefix + 'ImageEditor">' +
        '<span class="image-editor-label" id="' + prefix + 'ImageLabel">' + esc(inlineLabel) + ' <span class="hint">(optional)</span></span>' +
        '<label class="image-dropzone" id="' + prefix + 'Dropzone" for="' + prefix + 'Upload" tabindex="0" role="button" aria-label="' + esc(inlineLabel) + ': upload or drop an image">' +
          '<input id="' + prefix + 'Upload" class="image-upload-input" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" tabindex="-1" />' +
          '<img class="image-editor-preview" id="' + prefix + 'Preview" alt="Selected image preview" hidden />' +
          '<span class="image-dropzone-copy">' +
            '<strong id="' + prefix + 'DropTitle">Drop an image here or tap to upload</strong>' +
            '<span class="image-dropzone-sub">Choose from Photos or Files. Images are resized automatically.</span>' +
          '</span>' +
        '</label>' +
        '<div class="image-editor-actions">' +
          '<span id="' + prefix + 'UploadStatus" role="status" aria-live="polite"></span>' +
          '<button class="btn btn-danger btn-sm" type="button" id="' + prefix + 'RemoveImage" hidden>Remove Image</button>' +
        '</div>' +
        '<details class="image-editor-more">' +
          '<summary>Use an existing image or URL</summary>' +
          '<div class="form-grid-2" style="margin-top:10px;">' +
            '<div class="field"><label for="' + prefix + 'ImgPick">Media Library</label><select id="' + prefix + 'ImgPick">' + mediaOptionsHtml(current) + '</select></div>' +
            '<div class="field"><label for="' + prefix + 'Img">Image URL</label><input id="' + prefix + 'Img" type="text" value="' + esc(current) + '" placeholder="/api/media/… or https://…" /></div>' +
          '</div>' +
        '</details>' +
      '</div>'
    );
  }

  // Prevent the browser from navigating away when a file is dropped just outside a dropzone.
  window.addEventListener("dragover", (e) => {
    if (document.getElementById("dashboardView").hidden) return;
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (document.getElementById("dashboardView").hidden) return;
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) e.preventDefault();
  });

  function mountImageEditor(body, prefix, alt, usage) {
    const get = (suffix) => body.querySelector("#" + prefix + suffix);
    const zone = get("Dropzone");
    const fileInput = get("Upload");
    const preview = get("Preview");
    const remove = get("RemoveImage");
    const status = get("UploadStatus");
    const input = get("Img");
    const pick = get("ImgPick");
    const form = zone.closest("form");
    const saveButton = form.querySelector('button[type="submit"]');
    let busy = false;
    let localUrl = null;
    let sequence = 0;

    function releaseLocal() {
      if (localUrl) { URL.revokeObjectURL(localUrl); localUrl = null; }
    }
    function previewSource(value) {
      if (/^(assets\/)/.test(value)) return "/" + value;
      return value;
    }
    function refresh() {
      const value = localUrl || input.value.trim();
      const safe = localUrl || /^(https?:\/\/|\/(?!\/)|assets\/)/i.test(value);
      if (value && safe) {
        preview.src = previewSource(value);
        preview.hidden = false;
      } else {
        preview.removeAttribute("src");
        preview.hidden = true;
      }
      remove.hidden = !input.value.trim() && !busy;
      get("DropTitle").textContent = value ? "Drop or tap to replace image" : "Drop an image here or tap to upload";
      input.maxLength = 2048;
    }
    function setBusy(value) {
      busy = value;
      if (saveButton) saveButton.disabled = value;
      zone.setAttribute("aria-busy", value ? "true" : "false");
      refresh();
    }
    function syncPicker() {
      pick.value = Array.from(pick.options).some((o) => o.value === input.value) ? input.value : "";
    }

    async function uploadFile(file) {
      if (!file) return;
      if (busy) {
        status.textContent = "An image is already uploading. Please wait.";
        return;
      }
      const allowed = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
      if (!allowed.includes(file.type) && !( !file.type && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || ""))) {
        status.className = "image-upload-error";
        status.textContent = "Please choose a JPEG, PNG, WebP, or HEIC image.";
        return;
      }
      const token = ++sequence;
      status.className = "";
      status.textContent = "Optimizing and uploading image…";
      releaseLocal();
      localUrl = URL.createObjectURL(file);
      setBusy(true);
      try {
        const compressed = await compressImageFile(file);
        const titleInput = form.querySelector("#" + prefix + "Title");
        const res = await api("/api/admin/media", {
          method: "POST",
          body: JSON.stringify({ ...compressed, usage, alt: (titleInput && titleInput.value.trim()) || alt || file.name || "" }),
        });
        MEDIA_ITEMS.unshift(res.media);
        updateNavBadges();
        if (token !== sequence || !zone.isConnected) return;
        const option = document.createElement("option");
        option.value = res.media.url;
        option.textContent = res.media.filename;
        pick.appendChild(option);
        input.value = res.media.url;
        syncPicker();
        status.textContent = "Image uploaded. Save this item to publish it.";
      } catch (err) {
        if (token === sequence && zone.isConnected) {
          status.className = "image-upload-error";
          status.textContent = "Image upload failed. " + (err.message || "Please try another image.");
        }
      } finally {
        if (token === sequence) {
          releaseLocal();
          setBusy(false);
        }
      }
    }

    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (file) uploadFile(file);
    });
    zone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!busy) fileInput.click();
      }
    });
    zone.addEventListener("click", (e) => {
      if (busy && e.target !== fileInput) e.preventDefault();
    });
    let depth = 0;
    zone.addEventListener("dragenter", (e) => {
      e.preventDefault(); e.stopPropagation();
      depth++; zone.classList.add("is-dragging");
    });
    zone.addEventListener("dragover", (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      zone.classList.add("is-dragging");
    });
    zone.addEventListener("dragleave", (e) => {
      e.preventDefault(); e.stopPropagation();
      depth = Math.max(0, depth - 1);
      if (!depth) zone.classList.remove("is-dragging");
    });
    zone.addEventListener("drop", (e) => {
      e.preventDefault(); e.stopPropagation();
      depth = 0; zone.classList.remove("is-dragging");
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) {
        if (files.length > 1) {
          status.className = "image-upload-error";
          status.textContent = "Please drop one image at a time.";
          return;
        }
        uploadFile(files[0]);
      } else {
        status.className = "image-upload-error";
        status.textContent = "Drop an image file, or tap to choose one.";
      }
    });
    remove.addEventListener("click", () => {
      sequence++;
      releaseLocal();
      input.value = "";
      fileInput.value = "";
      syncPicker();
      status.className = "";
      status.textContent = "Image removed. Save this item to publish the change.";
      setBusy(false);
    });
    pick.addEventListener("change", () => {
      if (busy) { syncPicker(); return; }
      if (pick.value) {
        input.value = pick.value;
        status.className = "";
        status.textContent = "";
        refresh();
      }
    });
    input.addEventListener("input", () => {
      if (!busy) { syncPicker(); refresh(); }
    });
    refresh();
    return { isBusy: () => busy, getValue: () => input.value.trim() };
  }

  function openEventEditor(existing) {
    const ev = existing ? clone(existing) : {
      id: "ev-" + Date.now(),
      date: todayIso(),
      dateDisplay: "",
      category: "Keynote",
      title: "",
      venue: "",
      role: "",
      description: "",
      link: "",
      linkLabel: "Event Details",
      image: "",
      featured: false,
    };

    const categories = ["Keynote", "Panel", "Podcast", "Media", "Workshop", "Conference", "Lecture", "Interview", "Advisory"];
    openModal(
      existing ? "Edit Event" : "Add New Event",
      '<form id="eventForm" class="stack-md">' +
        '<div class="form-grid-2">' +
          '<div class="field full"><label for="efTitle">Event Title *</label><input id="efTitle" type="text" required value="' + esc(ev.title) + '" placeholder="e.g. Keynote at Global AI &amp; Language Summit" /></div>' +
          '<div class="field"><label for="efDate">Calendar Date *</label><input id="efDate" type="date" required value="' + esc(ev.date) + '" /><span class="hint">Day shown on the website calendar.</span></div>' +
          '<div class="field"><label for="efDateDisplay">Display Date <span class="hint">(optional)</span></label><input id="efDateDisplay" type="text" value="' + esc(ev.dateDisplay || "") + '" placeholder="e.g. March 28, 2027" /></div>' +
          '<div class="field"><label for="efCat">Category / Badge</label><input id="efCat" list="evCatList" type="text" value="' + esc(ev.category || "") + '" /><datalist id="evCatList">' + categories.map((c) => '<option value="' + esc(c) + '"></option>').join("") + '</datalist></div>' +
          '<div class="field"><label for="efRole">Your Role</label><input id="efRole" type="text" value="' + esc(ev.role || "") + '" placeholder="Keynote Speaker, Panelist, Co-Chair" /></div>' +
          '<div class="field full"><label for="efVenue">Venue / Location</label><input id="efVenue" type="text" value="' + esc(ev.venue || "") + '" placeholder="University, City, or Virtual" /></div>' +
          '<div class="field"><label for="efLink">Link URL</label><input id="efLink" type="url" value="' + esc(ev.link || "") + '" placeholder="https://…" /></div>' +
          '<div class="field"><label for="efLinkLabel">Link Button Label</label><input id="efLinkLabel" type="text" value="' + esc(ev.linkLabel || "") + '" placeholder="Event Details" /></div>' +
          '<div class="field full"><label for="efDesc">Summary</label><textarea id="efDesc" placeholder="Brief description of the talk, panel, or appearance…">' + esc(ev.description || "") + '</textarea></div>' +
          imageEditorHtml("ef", ev, "Event Photo or Flyer") +
          '<div class="field full"><label class="checkbox-row"><input id="efFeatured" type="checkbox"' + (ev.featured ? " checked" : "") + ' /><span>Mark as Featured Event</span></label></div>' +
        "</div>" +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button class="btn btn-ghost" type="button" id="efCancel">Cancel</button>' +
          '<button class="btn btn-primary" type="submit">Save Event</button>' +
        "</div>" +
      "</form>",
      (body) => {
        body.querySelector("#efCancel").addEventListener("click", closeModal);
        const upload = mountImageEditor(body, "ef", ev.title || "", "event");
        const dateInput = body.querySelector("#efDate");
        const displayInput = body.querySelector("#efDateDisplay");
        let lastDate = dateInput.value;
        let dateChoicesChanged = false;
        function readableEventDate(iso) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
          const parts = iso.split("-").map(Number);
          return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });
        }
        function syncCalendarDate() {
          const value = dateInput.value;
          if (!value || value === lastDate) return;
          lastDate = value;
          dateChoicesChanged = true;
          displayInput.value = readableEventDate(value);
        }
        function syncDisplayDate() {
          const parsed = parseEventDisplayDate(displayInput.value);
          if (parsed) {
            dateInput.value = parsed;
            lastDate = parsed;
            dateChoicesChanged = true;
          }
        }
        dateInput.addEventListener("change", syncCalendarDate);
        dateInput.addEventListener("input", syncCalendarDate);
        displayInput.addEventListener("input", syncDisplayDate);
        displayInput.addEventListener("change", syncDisplayDate);

        body.querySelector("#eventForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (upload.isBusy()) return toast("Please wait for the image upload to finish.", "error");
          const displayedDate = parseEventDisplayDate(displayInput.value);
          const typedDisplayChanged = dateChoicesChanged && displayInput.value.trim() !== String(ev.dateDisplay || "") && displayedDate;
          if (typedDisplayChanged) dateInput.value = displayedDate;
          const dateVal = dateInput.value.trim() || displayedDate;
          if (!dateVal) return toast("Please choose the event's calendar date.", "error");
          const dispVal = displayInput.value.trim() || readableEventDate(dateVal);
          const updated = {
            ...clone(ev),
            dateVersion: 2,
            calendarUpdatedAt: new Date().toISOString(),
            id: ev.id,
            date: dateVal,
            dateDisplay: dispVal,
            status: dateVal >= todayIso() ? "upcoming" : "past",
            category: body.querySelector("#efCat").value.trim() || "Speaking",
            title: body.querySelector("#efTitle").value.trim(),
            venue: body.querySelector("#efVenue").value.trim(),
            role: body.querySelector("#efRole").value.trim(),
            description: body.querySelector("#efDesc").value.trim(),
            link: body.querySelector("#efLink").value.trim(),
            linkLabel: body.querySelector("#efLinkLabel").value.trim() || "Event Details",
            image: upload.getValue(),
            imageUrl: upload.getValue(),
            featured: body.querySelector("#efFeatured").checked,
          };
          if (!updated.title) return toast("Event title is required.", "error");
          const list = (MERGED.events || []).slice();
          const idx = list.findIndex((x) => x.id === updated.id);
          if (idx >= 0) list[idx] = updated;
          else list.unshift(updated);
          await saveContent({ events: list }, existing ? "events.update" : "events.add", updated.title);
          closeModal();
          renderActiveTab();
        });
      }
    );
  }

  // ==================== TAB 3: WORKS & PUBLICATIONS (+ ESSAYS) ====================
  function renderWorksTab() {
    const el = document.getElementById("tab-works");
    const works = MERGED.works || [];
    const essays = MERGED.essays || [];
    const types = Array.from(new Set(works.map((w) => w.type).filter(Boolean)));

    let listHtml = "";
    if (workMode === "works") {
      const filtered = works.filter((w) => {
        if (workTypeFilter !== "ALL" && w.type !== workTypeFilter) return false;
        if (workSearch) {
          const hay = [w.title, w.authors, w.venue, w.type, (w.topics || []).join(" "), w.abstract].join(" ").toLowerCase();
          if (!hay.includes(workSearch.toLowerCase())) return false;
        }
        return true;
      });
      listHtml = filtered.length === 0
        ? '<div class="card"><p class="muted" style="margin:0;">No matching works found.</p></div>'
        : filtered.map((w) =>
            '<div class="item-row">' +
              '<div class="item-row-main">' +
                '<div class="item-row-meta">' +
                  '<span class="mono">' + esc(w.year || "") + '</span>' +
                  '<span class="pill-mini">' + esc(w.type || "Work") + '</span>' +
                  (w.featured ? '<span class="pill-mini is-warm">Featured</span>' : "") +
                  ((w.topics || []).slice(0, 3).map((t) => '<span class="pill-mini is-muted">' + esc(t) + "</span>").join("")) +
                "</div>" +
                '<h3 class="item-row-title">' + esc(w.title) + '</h3>' +
                '<p class="item-row-desc">' + esc(w.venue || w.authors || "") + "</p>" +
              "</div>" +
              '<div class="item-row-actions">' +
                '<button class="btn btn-secondary btn-sm" type="button" data-wk-edit="' + esc(w.id) + '">Edit</button>' +
                '<button class="btn btn-ghost btn-sm" type="button" data-wk-dup="' + esc(w.id) + '">Duplicate</button>' +
                '<button class="btn btn-danger btn-sm" type="button" data-wk-del="' + esc(w.id) + '">Delete</button>' +
              "</div>" +
            "</div>"
          ).join("");
    } else {
      const filtered = essays.filter((es) => {
        if (!workSearch) return true;
        const hay = [es.title, es.category, es.date, es.excerpt].join(" ").toLowerCase();
        return hay.includes(workSearch.toLowerCase());
      });
      listHtml = filtered.length === 0
        ? '<div class="card"><p class="muted" style="margin:0;">No matching essays found.</p></div>'
        : filtered.map((es) =>
            '<div class="item-row">' +
              '<div class="item-row-main">' +
                '<div class="item-row-meta">' +
                  '<span class="mono">' + esc(es.date || "") + '</span>' +
                  '<span class="pill-mini is-sage">' + esc(es.category || "Essay") + '</span>' +
                  (es.readTime ? '<span class="muted">' + esc(es.readTime) + '</span>' : "") +
                "</div>" +
                '<h3 class="item-row-title">' + esc(es.title) + '</h3>' +
                '<p class="item-row-desc">' + esc((es.excerpt || "").slice(0, 150)) + "</p>" +
              "</div>" +
              '<div class="item-row-actions">' +
                '<button class="btn btn-secondary btn-sm" type="button" data-es-edit="' + esc(es.id) + '">Edit</button>' +
                '<button class="btn btn-danger btn-sm" type="button" data-es-del="' + esc(es.id) + '">Delete</button>' +
              "</div>" +
            "</div>"
          ).join("");
    }

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Works, Publications &amp; Projects</h1><p>Manage books, papers, articles, interviews, Zoorna Institute / nonprofit projects, advisory work, and essays. Changes immediately update the Research Archive and Search bar.</p></div>' +
        '<div class="panel-actions">' +
          '<button class="btn btn-primary" type="button" id="addWorkBtn">+ Add Work / Publication</button>' +
          '<button class="btn btn-secondary" type="button" id="addEssayBtn">+ Add Essay</button>' +
        "</div>" +
      "</div>" +
      '<div class="toolbar">' +
        '<div class="pill-bar">' +
          '<button class="pill ' + (workMode === "works" ? "is-active" : "") + '" data-wmode="works" type="button">Publications &amp; Projects (' + works.length + ')</button>' +
          '<button class="pill ' + (workMode === "essays" ? "is-active" : "") + '" data-wmode="essays" type="button">Essays (' + essays.length + ')</button>' +
        "</div>" +
        '<input type="search" id="wkSearchInput" value="' + esc(workSearch) + '" placeholder="Search title, topic, publisher…" />' +
        (workMode === "works"
          ? '<select id="wkTypeSelect" style="width:auto;min-width:160px;">' +
              '<option value="ALL">All Categories</option>' +
              types.map((t) => '<option value="' + esc(t) + '"' + (workTypeFilter === t ? " selected" : "") + ">" + esc(t) + "</option>").join("") +
            "</select>"
          : "") +
      "</div>" +
      '<div class="item-list">' + listHtml + "</div>";

    el.querySelector("#addWorkBtn").addEventListener("click", () => openWorkEditor(null));
    el.querySelector("#addEssayBtn").addEventListener("click", () => openEssayEditor(null));
    el.querySelectorAll("[data-wmode]").forEach((b) => {
      b.addEventListener("click", () => {
        workMode = b.getAttribute("data-wmode");
        renderWorksTab();
      });
    });
    el.querySelector("#wkSearchInput").addEventListener("input", (e) => {
      workSearch = e.target.value;
      renderWorksTab();
    });
    const ts = el.querySelector("#wkTypeSelect");
    if (ts) ts.addEventListener("change", () => { workTypeFilter = ts.value; renderWorksTab(); });

    el.querySelectorAll("[data-wk-edit]").forEach((b) => {
      b.addEventListener("click", () => {
        const found = (MERGED.works || []).find((x) => x.id === b.getAttribute("data-wk-edit"));
        if (found) openWorkEditor(found);
      });
    });
    el.querySelectorAll("[data-wk-dup]").forEach((b) => {
      b.addEventListener("click", async () => {
        const found = (MERGED.works || []).find((x) => x.id === b.getAttribute("data-wk-dup"));
        if (!found) return;
        const copy = { ...clone(found), id: "pub-" + Date.now(), title: found.title + " (Copy)" };
        await saveContent({ works: [copy, ...(MERGED.works || [])] }, "works.duplicate", copy.title);
        renderWorksTab();
      });
    });
    el.querySelectorAll("[data-wk-del]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.getAttribute("data-wk-del");
        const found = (MERGED.works || []).find((x) => x.id === id);
        if (!found) return;
        confirmAction("Delete Work", 'Remove "' + found.title + '" from your archive?', "Delete Work", async () => {
          await saveContent({ works: (MERGED.works || []).filter((x) => x.id !== id) }, "works.delete", found.title);
          renderWorksTab();
        });
      });
    });
    el.querySelectorAll("[data-es-edit]").forEach((b) => {
      b.addEventListener("click", () => {
        const found = (MERGED.essays || []).find((x) => x.id === b.getAttribute("data-es-edit"));
        if (found) openEssayEditor(found);
      });
    });
    el.querySelectorAll("[data-es-del]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.getAttribute("data-es-del");
        const found = (MERGED.essays || []).find((x) => x.id === id);
        if (!found) return;
        confirmAction("Delete Essay", 'Remove "' + found.title + '"?', "Delete Essay", async () => {
          await saveContent({ essays: (MERGED.essays || []).filter((x) => x.id !== id) }, "essays.delete", found.title);
          renderWorksTab();
        });
      });
    });
  }

  function openWorkEditor(existing) {
    const w = existing ? clone(existing) : {
      id: "pub-" + Date.now(),
      year: new Date().getFullYear(),
      dateLabel: String(new Date().getFullYear()),
      type: "Proceedings Article",
      topics: [],
      title: "",
      authors: "Karine Megerdoomian",
      venue: "",
      abstract: "",
      weblink: "",
      weblinkLabel: "Read Publication",
      secondaryLink: "",
      secondaryLabel: "",
      featured: false,
      image: "",
    };
    const typeChoices = ["Book", "Book Chapter", "Proceedings Article", "Journal Article", "Presentation", "Interview / Media", "Zoorna Institute Project", "Advisory Project", "Report"];
    openModal(
      existing ? "Edit Work / Publication" : "Add Work / Publication",
      '<form id="workForm" class="stack-md">' +
        '<div class="form-grid-2">' +
          '<div class="field full"><label for="wfTitle">Title *</label><input id="wfTitle" type="text" required value="' + esc(w.title) + '" /></div>' +
          '<div class="field"><label for="wfType">Category / Type</label><input id="wfType" list="wkTypeList" type="text" value="' + esc(w.type || "") + '" /><datalist id="wkTypeList">' + typeChoices.map((c) => '<option value="' + esc(c) + '"></option>').join("") + '</datalist></div>' +
          '<div class="field"><label for="wfYear">Year</label><input id="wfYear" type="number" min="1980" max="2040" value="' + esc(w.year || "") + '" /></div>' +
          '<div class="field"><label for="wfDateLabel">Date Label</label><input id="wfDateLabel" type="text" value="' + esc(w.dateLabel || "") + '" placeholder="e.g. October 2026" /></div>' +
          '<div class="field"><label for="wfAuthors">Authors</label><input id="wfAuthors" type="text" value="' + esc(w.authors || "") + '" /></div>' +
          '<div class="field full"><label for="wfVenue">Venue / Publisher</label><input id="wfVenue" type="text" value="' + esc(w.venue || "") + '" /></div>' +
          '<div class="field full"><label for="wfTopics">Topics <span class="hint">(comma-separated)</span></label><input id="wfTopics" type="text" value="' + esc((w.topics || []).join(", ")) + '" placeholder="Cultural AI, Persian NLP, Complex Predicates" /></div>' +
          '<div class="field full"><label for="wfAbstract">Summary / Abstract</label><textarea id="wfAbstract">' + esc(w.abstract || "") + '</textarea></div>' +
          '<div class="field"><label for="wfLink">External Link URL</label><input id="wfLink" type="url" value="' + esc(w.weblink || "") + '" placeholder="https://…" /></div>' +
          '<div class="field"><label for="wfLinkLabel">Link Button Label</label><input id="wfLinkLabel" type="text" value="' + esc(w.weblinkLabel || "") + '" /></div>' +
          '<div class="field"><label for="wfSecLink">Secondary Link <span class="hint">(optional)</span></label><input id="wfSecLink" type="url" value="' + esc(w.secondaryLink || "") + '" /></div>' +
          '<div class="field"><label for="wfSecLabel">Secondary Label</label><input id="wfSecLabel" type="text" value="' + esc(w.secondaryLabel || "") + '" /></div>' +
          imageEditorHtml("wf", w, "Book Cover or Artwork") +
          '<div class="field full"><label class="checkbox-row"><input id="wfFeatured" type="checkbox"' + (w.featured ? " checked" : "") + ' /><span>Mark as Featured Work</span></label></div>' +
        "</div>" +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button class="btn btn-ghost" type="button" id="wfCancel">Cancel</button>' +
          '<button class="btn btn-primary" type="submit">Save Work</button>' +
        "</div>" +
      "</form>",
      (body) => {
        body.querySelector("#wfCancel").addEventListener("click", closeModal);
        const upload = mountImageEditor(body, "wf", w.title || "", "work");
        const imgIn = body.querySelector("#wfImg");
        body.querySelector("#workForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (upload.isBusy()) return toast("Please wait for the image upload to finish.", "error");
          const updated = {
            id: w.id,
            year: Number(body.querySelector("#wfYear").value) || new Date().getFullYear(),
            dateLabel: body.querySelector("#wfDateLabel").value.trim() || String(body.querySelector("#wfYear").value || ""),
            type: body.querySelector("#wfType").value.trim() || "Publication",
            topics: body.querySelector("#wfTopics").value.split(",").map((s) => s.trim()).filter(Boolean),
            title: body.querySelector("#wfTitle").value.trim(),
            authors: body.querySelector("#wfAuthors").value.trim(),
            venue: body.querySelector("#wfVenue").value.trim(),
            abstract: body.querySelector("#wfAbstract").value.trim(),
            weblink: body.querySelector("#wfLink").value.trim(),
            weblinkLabel: body.querySelector("#wfLinkLabel").value.trim() || "View Work",
            secondaryLink: body.querySelector("#wfSecLink").value.trim(),
            secondaryLabel: body.querySelector("#wfSecLabel").value.trim(),
            featured: body.querySelector("#wfFeatured").checked,
            image: upload.getValue(),
            imageUrl: upload.getValue(),
          };
          if (!updated.title) return toast("Title is required.", "error");
          const list = (MERGED.works || []).slice();
          const idx = list.findIndex((x) => x.id === updated.id);
          if (idx >= 0) list[idx] = updated;
          else list.unshift(updated);
          await saveContent({ works: list }, existing ? "works.update" : "works.add", updated.title);
          closeModal();
          renderActiveTab();
        });
      }
    );
  }

  function openEssayEditor(existing) {
    const es = existing ? clone(existing) : {
      id: "blog-" + Date.now(),
      date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
      readTime: "4 min read",
      category: "Cultural AI",
      title: "",
      excerpt: "",
      url: "",
      image: "",
    };
    openModal(
      existing ? "Edit Essay" : "Add New Essay",
      '<form id="essayForm" class="stack-md">' +
        '<div class="form-grid-2">' +
          '<div class="field full"><label for="esTitle">Essay Title *</label><input id="esTitle" type="text" required value="' + esc(es.title) + '" /></div>' +
          '<div class="field"><label for="esDate">Display Date</label><input id="esDate" type="text" value="' + esc(es.date || "") + '" placeholder="e.g. January 12, 2027" /></div>' +
          '<div class="field"><label for="esCat">Category / Topic</label><input id="esCat" type="text" value="' + esc(es.category || "") + '" /></div>' +
          '<div class="field"><label for="esRead">Read Time</label><input id="esRead" type="text" value="' + esc(es.readTime || "") + '" placeholder="4 min read" /></div>' +
          '<div class="field"><label for="esUrl">Essay URL</label><input id="esUrl" type="url" value="' + esc(es.url || "") + '" placeholder="https://…" /></div>' +
          '<div class="field full"><label for="esExcerpt">Summary / Excerpt</label><textarea id="esExcerpt">' + esc(es.excerpt || "") + '</textarea></div>' +
          imageEditorHtml("es", es, "Essay Image") +
        "</div>" +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button class="btn btn-ghost" type="button" id="esCancel">Cancel</button>' +
          '<button class="btn btn-primary" type="submit">Save Essay</button>' +
        "</div>" +
      "</form>",
      (body) => {
        body.querySelector("#esCancel").addEventListener("click", closeModal);
        const upload = mountImageEditor(body, "es", es.title || "", "essay");
        const imgIn = body.querySelector("#esImg");
        body.querySelector("#essayForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          if (upload.isBusy()) return toast("Please wait for the image upload to finish.", "error");
          const updated = {
            id: es.id,
            date: body.querySelector("#esDate").value.trim(),
            readTime: body.querySelector("#esRead").value.trim(),
            category: body.querySelector("#esCat").value.trim() || "Essay",
            title: body.querySelector("#esTitle").value.trim(),
            excerpt: body.querySelector("#esExcerpt").value.trim(),
            url: body.querySelector("#esUrl").value.trim(),
            image: upload.getValue(),
            imageUrl: upload.getValue(),
          };
          if (!updated.title) return toast("Title is required.", "error");
          const list = (MERGED.essays || []).slice();
          const idx = list.findIndex((x) => x.id === updated.id);
          if (idx >= 0) list[idx] = updated;
          else list.unshift(updated);
          await saveContent({ essays: list }, existing ? "essays.update" : "essays.add", updated.title);
          closeModal();
          renderActiveTab();
        });
      }
    );
  }

  // ==================== TAB 4: SITE DETAILS & COPY ====================
  function renderCopyTab() {
    const el = document.getElementById("tab-copy");
    const s = MERGED.settings || {};
    const ann = s.announcement || { enabled: false, text: "", linkLabel: "", linkUrl: "" };
    const ct = s.contact || { email: "", availabilityStatus: "", availabilityNote: "", keynoteTopics: [], links: [] };
    const phrases = (s.phrases || []).slice();
    const sections = (MERGED.sections || []).slice();

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Site Details &amp; Copy</h1><p>Edit your hero bio, sliding phrases, optional announcement banner, all 7 collapsible sections, and contact/social links.</p></div>' +
      "</div>" +
      '<div class="stack-lg">' +
        // 1. Identity & Hero
        '<div class="card stack-md">' +
          '<div class="card-head"><h2>Identity &amp; Hero</h2><button class="btn btn-primary btn-sm" type="button" id="saveHeroBtn">Save Hero &amp; Phrases</button></div>' +
          '<div class="form-grid-2">' +
            '<div class="field"><label for="stDisplayName">Display Name</label><input id="stDisplayName" type="text" value="' + esc(s.displayName || "") + '" /></div>' +
            '<div class="field"><label for="stEyebrow">Credentials / Eyebrow <span class="hint">(comma-separated)</span></label><input id="stEyebrow" type="text" value="' + esc((s.eyebrow || []).join(", ")) + '" /></div>' +
            '<div class="field"><label for="stHeroTitle">Hero Headline</label><input id="stHeroTitle" type="text" value="' + esc(s.heroTitle || "") + '" /></div>' +
            '<div class="field"><label for="stHeroAccent">Highlighted Phrase in Headline</label><input id="stHeroAccent" type="text" value="' + esc(s.heroTitleAccent || "") + '" /></div>' +
            '<div class="field full"><label for="stHeroOpening">Opening Quote / Words</label><textarea id="stHeroOpening">' + esc(s.heroOpening || "") + '</textarea></div>' +
            '<div class="field"><label for="stHeroSubLead">Bio Lead Sentence (Bold)</label><input id="stHeroSubLead" type="text" value="' + esc(s.heroSubLead || "") + '" /></div>' +
            '<div class="field"><label for="stPortraitSub">Portrait Card Subtitle</label><input id="stPortraitSub" type="text" value="' + esc(s.portraitCaptionSub || "") + '" /></div>' +
            '<div class="field full"><label for="stHeroSubBody">Bio Paragraph</label><textarea id="stHeroSubBody">' + esc(s.heroSubBody || "") + '</textarea></div>' +
          "</div>" +
          '<div class="field">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;"><label>Signature Sliding Phrases</label><button class="btn btn-ghost btn-sm" type="button" id="addPhraseBtn">+ Add Phrase</button></div>' +
            '<div class="stack-sm" id="phrasesEditor">' +
              phrases.map((p, idx) =>
                '<div class="repeater-row" data-pidx="' + idx + '">' +
                  '<input type="text" class="phrase-input" value="' + esc(p) + '" />' +
                  '<button class="btn btn-ghost btn-sm" type="button" data-p-up="' + idx + '" title="Move up">&uarr;</button>' +
                  '<button class="btn btn-ghost btn-sm" type="button" data-p-dn="' + idx + '" title="Move down">&darr;</button>' +
                  '<button class="btn btn-danger btn-sm" type="button" data-p-del="' + idx + '" title="Delete">&times;</button>' +
                "</div>"
              ).join("") +
            "</div>" +
          "</div>" +
        "</div>" +

        // 2. Announcement Banner
        '<div class="card stack-md">' +
          '<div class="card-head"><h2>Announcement Banner</h2><button class="btn btn-primary btn-sm" type="button" id="saveAnnBtn">Save Banner</button></div>' +
          '<label class="checkbox-row"><input id="annEnabled" type="checkbox"' + (ann.enabled || (MERGED.flags && MERGED.flags.announcementBanner) ? " checked" : "") + ' /><span>Show announcement banner at the top of the live site</span></label>' +
          '<div class="form-grid-2">' +
            '<div class="field full"><label for="annText">Banner Message</label><input id="annText" type="text" value="' + esc(ann.text || "") + '" placeholder="e.g. Speaking at EACL 2027 in Athens — SilkRoadNLP Workshop!" /></div>' +
            '<div class="field"><label for="annLinkLabel">Optional Link Label</label><input id="annLinkLabel" type="text" value="' + esc(ann.linkLabel || "") + '" placeholder="Learn more →" /></div>' +
            '<div class="field"><label for="annLinkUrl">Optional Link URL</label><input id="annLinkUrl" type="url" value="' + esc(ann.linkUrl || "") + '" placeholder="https://…" /></div>' +
          "</div>" +
          '<div class="banner-preview" id="annPreview">' +
            '<span>' + esc(ann.text || "Preview: Your announcement message appears here.") + '</span>' +
            (ann.linkLabel ? '<a href="#" onclick="return false;">' + esc(ann.linkLabel) + "</a>" : "") +
          "</div>" +
        "</div>" +

        // 3. All 7 Collapsible Sections
        '<div class="card stack-md">' +
          '<div class="card-head"><h2>All 7 Collapsible Sections</h2><button class="btn btn-primary btn-sm" type="button" id="saveSectionsBtn">Save All Sections</button></div>' +
          '<p class="muted" style="margin:0;font-size:0.86rem;">Customize any section’s title, collapsed intro subtitle, badge, optional expanded highlights, or extra links.</p>' +
          '<div class="stack-md" id="sectionsEditor">' +
            sections.map((sec, idx) =>
              '<details class="card" style="padding:14px 16px;"' + (idx === 0 ? " open" : "") + '>' +
                '<summary style="cursor:pointer;font-weight:700;color:var(--ink);font-family:var(--font-serif);">' + esc(sec.num) + ". " + esc(sec.title) + "</summary>" +
                '<div class="form-grid-2" style="margin-top:14px;" data-sec-idx="' + idx + '">' +
                  '<div class="field"><label>Section Title</label><input type="text" class="sec-title" value="' + esc(sec.title) + '" /></div>' +
                  '<div class="field"><label>Right-Side Badge</label><input type="text" class="sec-badge" value="' + esc(sec.badge || "") + '" /></div>' +
                  '<div class="field full"><label>Collapsed Intro Subtitle</label><input type="text" class="sec-sub" value="' + esc(sec.subtitle || "") + '" /></div>' +
                  '<div class="field full"><label>Expanded Highlights / Custom Note <span class="hint">(shown cleanly at top of expanded section when filled)</span></label><textarea class="sec-note" placeholder="Optional custom announcement, highlight, or bio update for this section…">' + esc(sec.expandedNote || "") + '</textarea></div>' +
                  '<div class="field full"><label>Custom Links <span class="hint">(one per line as: Label | https://url)</span></label><textarea class="sec-links" style="min-height:64px;" placeholder="Media Kit | https://…">' + esc((sec.links || []).map((l) => l.label + " | " + l.url).join("\n")) + '</textarea></div>' +
                "</div>" +
              "</details>"
            ).join("") +
          "</div>" +
        "</div>" +

        // 4. Contact & Social Links
        '<div class="card stack-md">' +
          '<div class="card-head"><h2>Contact, Availability &amp; Profile Links</h2><button class="btn btn-primary btn-sm" type="button" id="saveContactBtn">Save Contact &amp; Links</button></div>' +
          '<div class="form-grid-2">' +
            '<div class="field"><label for="ctEmailPublic">Public Contact Email <span class="hint">(optional display)</span></label><input id="ctEmailPublic" type="email" value="' + esc(ct.email || "") + '" placeholder="Leave blank to use forms only" /></div>' +
            '<div class="field"><label for="ctAvailStatus">Speaking Availability Eyebrow / Status</label><input id="ctAvailStatus" type="text" value="' + esc(ct.availabilityStatus || "") + '" /></div>' +
            '<div class="field full"><label for="ctAvailNote">Contact Intro Note</label><textarea id="ctAvailNote">' + esc(ct.availabilityNote || "") + '</textarea></div>' +
            '<div class="field full"><label for="ctTopics">Signature Keynote Topics <span class="hint">(one per line)</span></label><textarea id="ctTopics">' + esc((ct.keynoteTopics || []).join("\n")) + '</textarea></div>' +
            '<div class="field full"><label for="ctLinks">Social &amp; Profile Links <span class="hint">(one per line as: Label | https://url)</span></label><textarea id="ctLinks" style="min-height:130px;">' + esc((ct.links || []).map((l) => l.label + " | " + l.url).join("\n")) + '</textarea></div>' +
          "</div>" +
        "</div>" +
      "</div>";

    // Phrases actions
    function readPhrasesFromDom() {
      return Array.from(el.querySelectorAll(".phrase-input")).map((i) => i.value.trim()).filter(Boolean);
    }
    el.querySelector("#addPhraseBtn").addEventListener("click", () => {
      const next = [...readPhrasesFromDom(), "New signature phrase"];
      MERGED.settings.phrases = next;
      renderCopyTab();
    });
    el.querySelectorAll("[data-p-up]").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = Number(b.getAttribute("data-p-up"));
        const list = readPhrasesFromDom();
        if (idx > 0) { const t = list[idx - 1]; list[idx - 1] = list[idx]; list[idx] = t; }
        MERGED.settings.phrases = list;
        renderCopyTab();
      });
    });
    el.querySelectorAll("[data-p-dn]").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = Number(b.getAttribute("data-p-dn"));
        const list = readPhrasesFromDom();
        if (idx < list.length - 1) { const t = list[idx + 1]; list[idx + 1] = list[idx]; list[idx] = t; }
        MERGED.settings.phrases = list;
        renderCopyTab();
      });
    });
    el.querySelectorAll("[data-p-del]").forEach((b) => {
      b.addEventListener("click", () => {
        const idx = Number(b.getAttribute("data-p-del"));
        const list = readPhrasesFromDom();
        list.splice(idx, 1);
        MERGED.settings.phrases = list;
        renderCopyTab();
      });
    });

    // Save Hero & Phrases
    el.querySelector("#saveHeroBtn").addEventListener("click", async () => {
      const nextSettings = clone(MERGED.settings || {});
      nextSettings.displayName = el.querySelector("#stDisplayName").value.trim();
      nextSettings.portraitCaptionTitle = nextSettings.displayName;
      nextSettings.eyebrow = el.querySelector("#stEyebrow").value.split(",").map((x) => x.trim()).filter(Boolean);
      nextSettings.heroTitle = el.querySelector("#stHeroTitle").value.trim();
      nextSettings.heroTitleAccent = el.querySelector("#stHeroAccent").value.trim();
      nextSettings.heroOpening = el.querySelector("#stHeroOpening").value.trim();
      nextSettings.heroSubLead = el.querySelector("#stHeroSubLead").value.trim();
      nextSettings.heroSubBody = el.querySelector("#stHeroSubBody").value.trim();
      nextSettings.portraitCaptionSub = el.querySelector("#stPortraitSub").value.trim();
      nextSettings.phrases = readPhrasesFromDom();
      await saveContent({ settings: nextSettings }, "settings.hero_update", "Identity & Hero");
    });

    // Live preview for Announcement Banner
    const annTextEl = el.querySelector("#annText");
    const annLinkLabelEl = el.querySelector("#annLinkLabel");
    const updateAnnPrev = () => {
      const prev = el.querySelector("#annPreview");
      prev.innerHTML =
        "<span>" + esc(annTextEl.value.trim() || "Preview: Your announcement message appears here.") + "</span>" +
        (annLinkLabelEl.value.trim() ? '<a href="#" onclick="return false;">' + esc(annLinkLabelEl.value.trim()) + "</a>" : "");
    };
    annTextEl.addEventListener("input", updateAnnPrev);
    annLinkLabelEl.addEventListener("input", updateAnnPrev);

    el.querySelector("#saveAnnBtn").addEventListener("click", async () => {
      const enabled = el.querySelector("#annEnabled").checked;
      const nextSettings = clone(MERGED.settings || {});
      nextSettings.announcement = {
        enabled,
        text: annTextEl.value.trim(),
        linkLabel: annLinkLabelEl.value.trim(),
        linkUrl: el.querySelector("#annLinkUrl").value.trim(),
      };
      const nextFlags = clone(MERGED.flags || {});
      nextFlags.announcementBanner = enabled;
      await saveContent({ settings: nextSettings, flags: nextFlags }, "settings.announcement_update", enabled ? "Banner enabled" : "Banner disabled");
    });

    // Save 7 Sections
    el.querySelector("#saveSectionsBtn").addEventListener("click", async () => {
      const nextSections = clone(MERGED.sections || []);
      el.querySelectorAll("[data-sec-idx]").forEach((box) => {
        const i = Number(box.getAttribute("data-sec-idx"));
        if (!nextSections[i]) return;
        nextSections[i].title = box.querySelector(".sec-title").value.trim();
        nextSections[i].badge = box.querySelector(".sec-badge").value.trim();
        nextSections[i].subtitle = box.querySelector(".sec-sub").value.trim();
        nextSections[i].expandedNote = box.querySelector(".sec-note").value.trim();
        nextSections[i].links = box.querySelector(".sec-links").value
          .split("\n")
          .map((line) => line.split("|").map((p) => p.trim()))
          .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
          .map((parts) => ({ label: parts[0], url: parts[1] }));
      });
      await saveContent({ sections: nextSections }, "sections.update", "7 Collapsible Sections");
    });

    // Save Contact & Links
    el.querySelector("#saveContactBtn").addEventListener("click", async () => {
      const nextSettings = clone(MERGED.settings || {});
      nextSettings.contact = {
        ...(nextSettings.contact || {}),
        email: el.querySelector("#ctEmailPublic").value.trim(),
        availabilityStatus: el.querySelector("#ctAvailStatus").value.trim(),
        availabilityNote: el.querySelector("#ctAvailNote").value.trim(),
        keynoteTopics: el.querySelector("#ctTopics").value.split("\n").map((s) => s.trim()).filter(Boolean),
        links: el.querySelector("#ctLinks").value
          .split("\n")
          .map((line) => line.split("|").map((p) => p.trim()))
          .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
          .map((parts) => ({ label: parts[0], url: parts[1] })),
      };
      await saveContent({ settings: nextSettings }, "settings.contact_update", "Contact & Social Links");
    });
  }

  // ==================== TAB 5: PHOTOS & MEDIA ====================
  async function compressImageFile(file, maxDim = 1600, maxBytes = 1400 * 1024) {
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error("Could not decode image."));
        im.src = imgUrl;
      });
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);

      // Try WebP first, then JPEG fallback
      let mime = "image/webp";
      let dataUrl = canvas.toDataURL(mime, 0.86);
      if (!dataUrl.startsWith("data:image/webp")) {
        mime = "image/jpeg";
        dataUrl = canvas.toDataURL(mime, 0.86);
      }
      let quality = 0.82;
      while (dataUrl.length * 0.75 > maxBytes && quality >= 0.45) {
        dataUrl = canvas.toDataURL(mime, quality);
        quality -= 0.1;
      }
      return {
        mimeType: mime,
        dataBase64: dataUrl.split(",")[1],
        filename: (file.name || "photo").replace(/\.[^.]+$/, "") + (mime === "image/webp" ? ".webp" : ".jpg"),
      };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  function renderMediaTab() {
    const el = document.getElementById("tab-media");
    const heroOverride = MERGED.mediaOverrides && MERGED.mediaOverrides.heroPortrait;
    const currentPortrait = heroOverride || "/assets/images/karine-portrait-hero.webp";
    const vid = (MERGED.settings && MERGED.settings.video) || {};

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Photos &amp; Media</h1><p>Replace your Hero Portrait, manage your Overview Video settings, and upload images for works and events (auto-resized &amp; compressed to WebP/JPEG, max 1.5 MB).</p></div>' +
      "</div>" +
      '<div class="stack-lg">' +
        // Hero Portrait
        '<div class="card">' +
          '<div class="card-head"><h2>Hero Portrait</h2><span class="pill-mini ' + (heroOverride ? "is-sage" : "is-muted") + '">' + (heroOverride ? "Custom Portrait Active" : "Original Portrait") + '</span></div>' +
          '<div class="portrait-editor">' +
            '<img class="portrait-preview" src="' + esc(currentPortrait) + '" alt="Current Hero Portrait" />' +
            '<div class="stack-sm">' +
              '<p class="muted" style="margin:0;font-size:0.88rem;">Recommended 3:4 vertical portrait. Your photo is automatically resized and optimized before uploading.</p>' +
              '<div class="panel-actions">' +
                '<label class="btn btn-primary btn-sm" style="cursor:pointer;">Upload New Portrait<input id="heroPortraitInput" type="file" accept="image/webp,image/jpeg,image/png" hidden /></label>' +
                (heroOverride ? '<button class="btn btn-secondary btn-sm" type="button" id="revertPortraitBtn">Revert to Original</button>' : "") +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +

        // Overview Video Settings
        '<div class="card stack-md">' +
          '<div class="card-head"><h2>Overview Video Settings</h2><button class="btn btn-primary btn-sm" type="button" id="saveVideoBtn">Save Video Settings</button></div>' +
          '<label class="checkbox-row"><input id="vidVisible" type="checkbox"' + (MERGED.flags && MERGED.flags.overviewVideo !== false && vid.visible !== false ? " checked" : "") + ' /><span>Show Overview Video on the hero section</span></label>' +
          '<div class="form-grid-2">' +
            '<div class="field"><label for="vidTitle">Play Button Label</label><input id="vidTitle" type="text" value="' + esc(vid.title || "") + '" /></div>' +
            '<div class="field"><label for="vidCaption">Caption / Aria Label</label><input id="vidCaption" type="text" value="' + esc(vid.caption || "") + '" /></div>' +
            '<div class="field"><label for="vidUrl">Video URL (MP4)</label><input id="vidUrl" type="text" value="' + esc(vid.url || "") + '" /></div>' +
            '<div class="field"><label for="vidPoster">Poster Thumbnail URL</label><input id="vidPoster" type="text" value="' + esc(vid.poster || "") + '" /></div>' +
          "</div>" +
        "</div>" +

        // Uploaded Media Library
        '<div class="card stack-md">' +
          '<div class="card-head">' +
            '<h2>Uploaded Media Library (' + MEDIA_ITEMS.length + ')</h2>' +
            '<label class="btn btn-secondary btn-sm" style="cursor:pointer;">+ Upload Image<input id="libraryUploadInput" type="file" accept="image/webp,image/jpeg,image/png" hidden /></label>' +
          "</div>" +
          (MEDIA_ITEMS.length === 0
            ? '<p class="muted" style="margin:0;font-size:0.88rem;">No custom images uploaded yet. Upload an image above to use it in Events, Works, or as your Hero Portrait.</p>'
            : '<div class="media-grid">' +
                MEDIA_ITEMS.map((m) =>
                  '<div class="media-card">' +
                    '<img src="' + esc(m.url) + '" alt="' + esc(m.alt || m.filename) + '" loading="lazy" />' +
                    '<div class="media-card-body">' +
                      '<strong>' + esc(m.filename) + '</strong>' +
                      '<span class="mono muted">' + Math.round((m.size || 0) / 1024) + " KB · " + esc(m.mimeType) + '</span>' +
                      '<div class="panel-actions">' +
                        '<button class="btn btn-ghost btn-sm" type="button" data-copy-url="' + esc(m.url) + '">Copy URL</button>' +
                        '<button class="btn btn-danger btn-sm" type="button" data-del-media="' + esc(m.id) + '">Delete</button>' +
                      "</div>" +
                    "</div>" +
                  "</div>"
                ).join("") +
              "</div>") +
        "</div>" +
      "</div>";

    async function handleUpload(file, usage) {
      if (!file) return;
      toast("Optimizing & uploading image…");
      try {
        const compressed = await compressImageFile(file);
        const res = await api("/api/admin/media", {
          method: "POST",
          body: JSON.stringify({ ...compressed, usage, alt: file.name }),
        });
        MEDIA_ITEMS.unshift(res.media);
        updateNavBadges();
        if (usage === "hero-portrait") {
          const nextOverrides = { ...(MERGED.mediaOverrides || {}), heroPortrait: res.media.url };
          await saveContent({ mediaOverrides: nextOverrides }, "media.hero_portrait", res.media.id);
        } else {
          toast("Image uploaded to library.", "success");
        }
        renderMediaTab();
      } catch (err) {
        toast(err.message, "error");
      }
    }

    el.querySelector("#heroPortraitInput").addEventListener("change", (e) => handleUpload(e.target.files[0], "hero-portrait"));
    el.querySelector("#libraryUploadInput").addEventListener("change", (e) => handleUpload(e.target.files[0], "library"));

    const revBtn = el.querySelector("#revertPortraitBtn");
    if (revBtn) {
      revBtn.addEventListener("click", async () => {
        const nextOverrides = { ...(MERGED.mediaOverrides || {}), heroPortrait: null };
        await saveContent({ mediaOverrides: nextOverrides }, "media.revert_hero_portrait", "original");
        renderMediaTab();
      });
    }

    el.querySelector("#saveVideoBtn").addEventListener("click", async () => {
      const visible = el.querySelector("#vidVisible").checked;
      const nextSettings = clone(MERGED.settings || {});
      nextSettings.video = {
        visible,
        title: el.querySelector("#vidTitle").value.trim(),
        caption: el.querySelector("#vidCaption").value.trim(),
        url: el.querySelector("#vidUrl").value.trim(),
        poster: el.querySelector("#vidPoster").value.trim(),
      };
      const nextFlags = clone(MERGED.flags || {});
      nextFlags.overviewVideo = visible;
      await saveContent({ settings: nextSettings, flags: nextFlags }, "settings.video_update", "Overview Video");
    });

    el.querySelectorAll("[data-copy-url]").forEach((b) => {
      b.addEventListener("click", () => {
        navigator.clipboard.writeText(b.getAttribute("data-copy-url")).then(
          () => toast("Image URL copied.", "success"),
          () => toast("URL: " + b.getAttribute("data-copy-url"))
        );
      });
    });

    el.querySelectorAll("[data-del-media]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.getAttribute("data-del-media");
        confirmAction("Delete Image", "Permanently delete this uploaded image from storage?", "Delete", async () => {
          await api("/api/admin/media/" + encodeURIComponent(id), { method: "DELETE" });
          MEDIA_ITEMS = MEDIA_ITEMS.filter((m) => m.id !== id);
          if (MERGED.mediaOverrides && MERGED.mediaOverrides.heroPortrait === "/api/media/" + id) {
            MERGED.mediaOverrides.heroPortrait = null;
          }
          updateNavBadges();
          toast("Image deleted.", "success");
          renderMediaTab();
        });
      });
    });
  }

  // ==================== TAB 6: SECTIONS & FEATURE FLAGS ====================
  function renderFlagsTab() {
    const el = document.getElementById("tab-flags");
    const f = MERGED.flags || {};
    const secFlags = f.sections || {};

    const moduleDefs = [
      { key: "announcementBanner", label: "Announcement Banner", desc: "Top-of-page announcement strip (configure message in Site Details & Copy)." },
      { key: "overviewVideo", label: "Overview Video", desc: "1:02 narrated overview video card in the hero section." },
      { key: "unifiedSearch", label: "Unified Search & Filter Bar", desc: "Cross-site search and format/theme filter pills above the directory." },
      { key: "eventsCalendar", label: "Speaking & Media Calendar", desc: "Interactive month calendar inside the Events section." },
      { key: "researchArchive", label: "Research & Publications Archive", desc: "Filterable publications archive list inside Section 03." },
      { key: "researchExpandedByDefault", label: "Show All Research Items by Default", desc: "When off (default), the archive stays compact until a visitor clicks Show All or searches." },
      { key: "contactForm", label: "Contact Form", desc: "Direct Contact Dr. Megerdoomian tab in the inquiry section." },
      { key: "bookingForm", label: "Speaking & Advisory Booking Form", desc: "Structured speaking/advisory booking request tab." },
    ];

    const sectionDefs = (MERGED.sections || []).map((s) => ({
      key: s.id,
      label: s.num + ". " + s.title,
      desc: s.subtitle,
    }));

    function switchRow(attr, key, label, desc, checked) {
      return (
        '<div class="flag-row">' +
          '<div class="flag-info"><strong>' + esc(label) + '</strong><span>' + esc(desc || "") + '</span></div>' +
          '<label class="switch"><input type="checkbox" ' + attr + '="' + esc(key) + '"' + (checked ? " checked" : "") + ' /><span class="switch-track"></span></label>' +
        "</div>"
      );
    }

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Sections &amp; Feature Flags</h1><p>Turn modules or individual sections on or off instantly without deleting any content.</p></div>' +
        '<div class="panel-actions"><button class="btn btn-primary" type="button" id="saveFlagsBtn">Save Feature Flags</button></div>' +
      "</div>" +
      '<div class="form-grid-2">' +
        '<div class="card"><div class="card-head"><h2>Site Modules</h2></div>' +
          moduleDefs.map((d) => switchRow("data-flag", d.key, d.label, d.desc, Boolean(f[d.key]))).join("") +
        "</div>" +
        '<div class="card"><div class="card-head"><h2>7 Collapsible Sections</h2></div>' +
          sectionDefs.map((d) => switchRow("data-sec-flag", d.key, d.label, d.desc, secFlags[d.key] !== false)).join("") +
        "</div>" +
      "</div>";

    el.querySelector("#saveFlagsBtn").addEventListener("click", async () => {
      const nextFlags = clone(MERGED.flags || { sections: {} });
      nextFlags.sections = nextFlags.sections || {};
      el.querySelectorAll("[data-flag]").forEach((inp) => {
        nextFlags[inp.getAttribute("data-flag")] = inp.checked;
      });
      el.querySelectorAll("[data-sec-flag]").forEach((inp) => {
        nextFlags.sections[inp.getAttribute("data-sec-flag")] = inp.checked;
      });
      await saveContent({ flags: nextFlags }, "flags.update", "Feature Flags");
    });
  }

  // ==================== TAB 7: CONTACT & BOOKING INBOX ====================
  function renderInboxTab() {
    const el = document.getElementById("tab-inbox");
    const filtered = INBOX_ITEMS.filter((item) => {
      if (inboxStatusFilter !== "all" && item.status !== inboxStatusFilter) return false;
      if (inboxKindFilter !== "all" && item.kind !== inboxKindFilter) return false;
      return true;
    });

    if (!selectedInboxKey || !filtered.some((i) => i.key === selectedInboxKey)) {
      selectedInboxKey = filtered.length ? filtered[0].key : null;
    }
    const selected = filtered.find((i) => i.key === selectedInboxKey) || null;

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Contact &amp; Booking Inbox</h1><p>Read incoming messages and speaking requests submitted through your website forms.</p></div>' +
        '<div class="panel-actions"><button class="btn btn-secondary btn-sm" type="button" id="refreshInboxBtn">Refresh Inbox</button></div>' +
      "</div>" +
      '<div class="toolbar">' +
        '<div class="pill-bar">' +
          ["all", "unread", "replied", "archived"].map((st) =>
            '<button class="pill ' + (inboxStatusFilter === st ? "is-active" : "") + '" data-ist="' + st + '" type="button">' + st.charAt(0).toUpperCase() + st.slice(1) + "</button>"
          ).join("") +
        "</div>" +
        '<div class="pill-bar">' +
          ["all", "contact", "booking"].map((kd) =>
            '<button class="pill ' + (inboxKindFilter === kd ? "is-active" : "") + '" data-ikd="' + kd + '" type="button">' + (kd === "all" ? "All Types" : kd === "contact" ? "Contact" : "Booking") + "</button>"
          ).join("") +
        "</div>" +
      "</div>" +
      (filtered.length === 0
        ? '<div class="card"><p class="muted" style="margin:0;">No inbox submissions match this filter.</p></div>'
        : '<div class="inbox-layout">' +
            '<div class="stack-sm">' +
              filtered.map((item) =>
                '<button class="inbox-item ' + (item.key === selectedInboxKey ? "is-selected" : "") + " " + (item.status === "unread" ? "is-unread" : "") + '" type="button" data-iselect="' + esc(item.key) + '">' +
                  '<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">' +
                    '<strong style="color:var(--ink);font-size:0.9rem;">' + esc(item.name || "Unknown") + '</strong>' +
                    '<span class="pill-mini ' + (item.kind === "booking" ? "is-warm" : "") + '">' + (item.kind === "booking" ? "Booking" : "Contact") + "</span>" +
                  "</div>" +
                  '<span class="muted" style="font-size:0.8rem;">' + esc(item.engagementType || item.inquiryType || "") + "</span>" +
                  '<span class="mono muted" style="font-size:0.74rem;">' + esc(fmtDateTime(item.receivedAt)) + " · " + esc(item.status) + "</span>" +
                "</button>"
              ).join("") +
            "</div>" +
            (selected ? renderInboxDetail(selected) : "") +
          "</div>");

    el.querySelector("#refreshInboxBtn").addEventListener("click", async () => {
      await loadInbox();
      renderInboxTab();
      toast("Inbox refreshed.");
    });
    el.querySelectorAll("[data-ist]").forEach((b) => b.addEventListener("click", () => { inboxStatusFilter = b.getAttribute("data-ist"); renderInboxTab(); }));
    el.querySelectorAll("[data-ikd]").forEach((b) => b.addEventListener("click", () => { inboxKindFilter = b.getAttribute("data-ikd"); renderInboxTab(); }));
    el.querySelectorAll("[data-iselect]").forEach((b) => b.addEventListener("click", () => { selectedInboxKey = b.getAttribute("data-iselect"); renderInboxTab(); }));

    if (selected) {
      const statusSel = el.querySelector("#inboxStatusSelect");
      const noteIn = el.querySelector("#inboxNoteInput");
      const saveBtn = el.querySelector("#saveInboxMetaBtn");
      const delBtn = el.querySelector("#deleteInboxBtn");

      saveBtn.addEventListener("click", async () => {
        const res = await api("/api/admin/inbox/" + encodeURIComponent(selected.key), {
          method: "PATCH",
          body: JSON.stringify({ status: statusSel.value, note: noteIn.value }),
        });
        selected.status = res.meta.status;
        selected.note = res.meta.note;
        updateNavBadges();
        toast("Inbox item updated.", "success");
        renderInboxTab();
      });

      delBtn.addEventListener("click", () => {
        confirmAction("Delete Inquiry", "Permanently delete this message from " + (selected.name || "sender") + "?", "Delete", async () => {
          await api("/api/admin/inbox/" + encodeURIComponent(selected.key), { method: "DELETE" });
          INBOX_ITEMS = INBOX_ITEMS.filter((i) => i.key !== selected.key);
          selectedInboxKey = null;
          updateNavBadges();
          toast("Inquiry deleted.", "success");
          renderInboxTab();
        });
      });
    }
  }

  function renderInboxDetail(item) {
    const subj = encodeURIComponent("Re: " + (item.engagementType || item.inquiryType || "Your inquiry") + " — Dr. Karine Megerdoomian");
    const mailto = "mailto:" + encodeURIComponent(item.email || "") + "?subject=" + subj;
    const msgText = item.kind === "booking" ? item.notes : item.message;

    return (
      '<div class="card stack-md">' +
        '<div class="card-head">' +
          '<div><h2>' + esc(item.name || "Unknown") + '</h2><span class="mono muted" style="font-size:0.78rem;">' + esc(item.referenceId || item.key) + " · " + esc(fmtDateTime(item.receivedAt)) + '</span></div>' +
          '<div class="panel-actions">' +
            '<a class="btn btn-primary btn-sm" href="' + mailto + '">Reply via Email &#8599;</a>' +
            '<button class="btn btn-danger btn-sm" type="button" id="deleteInboxBtn">Delete</button>' +
          "</div>" +
        "</div>" +
        '<dl class="inbox-detail-grid">' +
          '<div><dt>Email</dt><dd>' + esc(item.email || "—") + "</dd></div>" +
          '<div><dt>Type</dt><dd>' + esc(item.engagementType || item.inquiryType || "—") + "</dd></div>" +
          '<div><dt>Organization</dt><dd>' + esc(item.organization || item.affiliation || "—") + "</dd></div>" +
          (item.kind === "booking"
            ? '<div><dt>Target Date</dt><dd>' + esc(item.targetDate || "Flexible") + "</dd></div>" +
              '<div><dt>Format</dt><dd>' + esc(item.format || "—") + "</dd></div>" +
              '<div><dt>Budget</dt><dd>' + esc(item.budget || "—") + "</dd></div>"
            : "") +
        "</dl>" +
        '<div><strong style="font-size:0.82rem;color:var(--ink);">Message / Notes</strong><p style="margin:6px 0 0;white-space:pre-wrap;color:var(--ink);">' + esc(msgText || "(No message provided)") + "</p></div>" +
        '<div class="form-grid-2" style="border-top:1px solid var(--border);padding-top:14px;">' +
          '<div class="field"><label for="inboxStatusSelect">Status</label><select id="inboxStatusSelect">' +
            '<option value="unread"' + (item.status === "unread" ? " selected" : "") + '>Unread</option>' +
            '<option value="replied"' + (item.status === "replied" ? " selected" : "") + '>Replied</option>' +
            '<option value="archived"' + (item.status === "archived" ? " selected" : "") + '>Archived</option>' +
          "</select></div>" +
          '<div class="field full"><label for="inboxNoteInput">Private Internal Note</label><textarea id="inboxNoteInput" style="min-height:70px;" placeholder="Add scheduling notes, fee quote, or follow-up reminder…">' + esc(item.note || "") + "</textarea></div>" +
        "</div>" +
        '<div><button class="btn btn-secondary btn-sm" type="button" id="saveInboxMetaBtn">Save Status &amp; Note</button></div>' +
      "</div>"
    );
  }

  // ==================== TAB 8: AUDIT, BACKUP & SAFETY ====================
  function renderSafetyTab() {
    const el = document.getElementById("tab-safety");
    const resetScopes = [
      { scope: "events", label: "Reset Events" },
      { scope: "works", label: "Reset Works" },
      { scope: "essays", label: "Reset Essays" },
      { scope: "settings", label: "Reset Site Copy" },
      { scope: "sections", label: "Reset 7 Sections" },
      { scope: "flags", label: "Reset Feature Flags" },
      { scope: "mediaOverrides", label: "Reset Hero Portrait" },
    ];

    el.innerHTML =
      '<div class="panel-head">' +
        '<div><h1>Audit Log, Backup &amp; Safety</h1><p>Export or restore full JSON backups, review the last 100 admin actions, or safely reset any section back to the original baseline.</p></div>' +
      "</div>" +
      '<div class="stack-lg">' +
        '<div class="form-grid-2">' +
          '<div class="card stack-md">' +
            '<div class="card-head"><h2>Backup &amp; Restore</h2></div>' +
            '<p class="muted" style="margin:0;font-size:0.87rem;">Download a full JSON snapshot of all your edits, or restore a previous backup file at any time.</p>' +
            '<div class="panel-actions">' +
              '<button class="btn btn-primary btn-sm" type="button" id="exportBackupBtn">Export Full Backup (JSON)</button>' +
              '<label class="btn btn-secondary btn-sm" style="cursor:pointer;">Restore from Backup (JSON)<input id="restoreBackupInput" type="file" accept="application/json,.json" hidden /></label>' +
            "</div>" +
          "</div>" +
          '<div class="card stack-md">' +
            '<div class="card-head"><h2>Reset to Original Baseline</h2></div>' +
            '<p class="muted" style="margin:0;font-size:0.87rem;">Experiment freely—you can always revert a single area or reset the entire site back to the verified original baseline.</p>' +
            '<div class="panel-actions">' +
              resetScopes.map((r) => '<button class="btn btn-ghost btn-sm" type="button" data-reset-scope="' + r.scope + '">' + esc(r.label) + "</button>").join("") +
            "</div>" +
            '<div style="border-top:1px solid var(--border);padding-top:12px;">' +
              '<button class="btn btn-danger btn-sm" type="button" id="resetAllBtn">Reset All Content to Original Baseline</button>' +
            "</div>" +
          "</div>" +
        "</div>" +

        '<div class="card">' +
          '<div class="card-head"><h2>Admin Action Audit Log (Last 100)</h2><button class="btn btn-ghost btn-sm" type="button" id="refreshAuditBtn">Refresh</button></div>' +
          (AUDIT_ENTRIES.length === 0
            ? '<p class="muted" style="margin:0;">No audit entries yet.</p>'
            : '<div class="audit-table-wrap"><table class="audit-table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>' +
                AUDIT_ENTRIES.map((a) =>
                  "<tr>" +
                    '<td class="mono" style="white-space:nowrap;">' + esc(fmtDateTime(a.at)) + "</td>" +
                    "<td>" + esc(a.actor) + "</td>" +
                    '<td><span class="pill-mini">' + esc(a.action) + "</span></td>" +
                    "<td>" + esc(a.target || "—") + "</td>" +
                    '<td class="muted">' + esc(a.details || "") + "</td>" +
                  "</tr>"
                ).join("") +
              "</tbody></table></div>") +
        "</div>" +
      "</div>";

    el.querySelector("#exportBackupBtn").addEventListener("click", async () => {
      try {
        const res = await api("/api/admin/backup");
        const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "karine-site-backup-" + todayIso() + ".json";
        a.click();
        URL.revokeObjectURL(url);
        toast("Backup downloaded.", "success");
        await loadAudit();
        renderSafetyTab();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    el.querySelector("#restoreBackupInput").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        confirmAction(
          "Restore from Backup",
          "Replace your current live overrides with the contents of " + file.name + "?",
          "Restore Backup",
          async () => {
            const res = await api("/api/admin/restore", {
              method: "POST",
              body: JSON.stringify(parsed),
            });
            OVERRIDES = res.content || {};
            rebuildMerged();
            await loadAudit();
            toast("Backup restored and live.", "success");
            renderSafetyTab();
          }
        );
      } catch (_) {
        toast("Invalid JSON backup file.", "error");
      }
      e.target.value = "";
    });

    el.querySelectorAll("[data-reset-scope]").forEach((b) => {
      b.addEventListener("click", () => {
        const scope = b.getAttribute("data-reset-scope");
        confirmAction("Reset " + scope, "Revert " + scope + " back to the original baseline?", "Reset", async () => {
          const res = await api("/api/admin/reset", { method: "POST", body: JSON.stringify({ scope }) });
          OVERRIDES = res.content || {};
          rebuildMerged();
          await loadAudit();
          toast("Reset " + scope + " to baseline.", "success");
          renderSafetyTab();
        });
      });
    });

    el.querySelector("#resetAllBtn").addEventListener("click", () => {
      confirmAction(
        "Reset All Content to Original Baseline",
        "This removes all custom overrides across events, works, essays, copy, sections, flags, and portrait selection, restoring the original verified website. Uploaded media and inbox messages are not deleted.",
        "Reset Everything",
        async () => {
          const res = await api("/api/admin/reset", { method: "POST", body: JSON.stringify({ scope: "all" }) });
          OVERRIDES = res.content || {};
          rebuildMerged();
          await loadAudit();
          toast("All content reset to original baseline.", "success");
          renderSafetyTab();
        }
      );
    });

    el.querySelector("#refreshAuditBtn").addEventListener("click", async () => {
      await loadAudit();
      renderSafetyTab();
      toast("Audit log refreshed.");
    });
  }

  function renderActiveTab() {
    if (!MERGED) return;
    if (ACTIVE_TAB === "overview") renderOverview();
    else if (ACTIVE_TAB === "events") renderEventsTab();
    else if (ACTIVE_TAB === "works") renderWorksTab();
    else if (ACTIVE_TAB === "copy") renderCopyTab();
    else if (ACTIVE_TAB === "media") renderMediaTab();
    else if (ACTIVE_TAB === "flags") renderFlagsTab();
    else if (ACTIVE_TAB === "inbox") renderInboxTab();
    else if (ACTIVE_TAB === "safety") renderSafetyTab();
  }

  // ==================== DATA LOADERS & BOOT ====================
  async function loadInbox() {
    const res = await api("/api/admin/inbox");
    INBOX_ITEMS = res.items || [];
    updateNavBadges();
  }

  async function loadAudit() {
    const res = await api("/api/admin/audit");
    AUDIT_ENTRIES = res.entries || [];
  }

  function showLoadError() {
    showView("loading");
    document.getElementById("authLoadingMessage").hidden = true;
    document.getElementById("authLoadingError").hidden = false;
  }

  function withTimeout(promise, ms = 12000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The admin service took too long to respond.")), ms);
      Promise.resolve(promise).then(
        (value) => { clearTimeout(timer); resolve(value); },
        (err) => { clearTimeout(timer); reject(err); }
      );
    });
  }

  async function bootDashboard() {
    try {
      await withTimeout(loadDashboard(), 15000);
    } catch (err) {
      if (!(err && err.message === "Unauthorized" && !document.getElementById("loginView").hidden)) showLoadError();
    }
  }

  async function loadDashboard() {
    showView("loading");
    document.getElementById("authLoadingMessage").hidden = false;
    document.getElementById("authLoadingError").hidden = true;
    document.getElementById("accountNameLabel").textContent = (USER && USER.name) ? USER.name.split(" ")[0] : "Account";
    document.getElementById("accountMenuName").textContent = (USER && USER.name) || "";
    document.getElementById("accountMenuEmail").textContent = (USER && USER.email) || "";
    document.getElementById("accountMenuVia").textContent = USER && USER.via === "cloudflare-access" ? "Cloudflare Access" : "Session Cookie";

    const [baseRes, ovRes, contentRes, mediaRes, inboxRes, auditRes] = await Promise.all([
      fetch("/assets/site-baseline.json").then((r) => r.json()),
      api("/api/admin/overview"),
      api("/api/admin/content"),
      api("/api/admin/media"),
      api("/api/admin/inbox"),
      api("/api/admin/audit"),
    ]);

    BASELINE = baseRes;
    OVERVIEW = ovRes;
    OVERRIDES = contentRes.content || {};
    MEDIA_ITEMS = mediaRes.items || [];
    INBOX_ITEMS = inboxRes.items || [];
    AUDIT_ENTRIES = auditRes.entries || [];

    rebuildMerged();
    showView("dashboard");
    renderActiveTab();
  }

  async function init() {
    showView("loading");
    document.getElementById("authLoadingMessage").hidden = false;
    document.getElementById("authLoadingError").hidden = true;
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      let status;
      try {
        status = await withTimeout(api("/api/admin/auth-status", {
          cache: "no-store",
          ...(controller ? { signal: controller.signal } : {}),
        }));
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (!status || status.ok !== true || typeof status.initialized !== "boolean" || typeof status.authenticated !== "boolean") {
        throw new Error("Invalid response from the admin service.");
      }
      if (!status.initialized) {
        showView("setup");
      } else if (!status.authenticated) {
        showView("login");
      } else {
        USER = status.user;
        await bootDashboard();
      }
    } catch (_) {
      showLoadError();
    }
  }

  document.getElementById("authRetryBtn").addEventListener("click", init);
  init();
})();
