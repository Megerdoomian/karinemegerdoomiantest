/* ==========================================================================
   Dr. Karine Megerdoomian — Interactive Engine
   Micro-interactions: Toggle Squash, Magnetic Button, Tap Pill Glide,
   Skeleton Handoff, Button-to-Progress, Origin-Aware Menu, Search Expand,
   Floating-Label Validation Checkmarks, Live Filter Count Handoff
   ========================================================================== */

(function () {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DATA = window.KM_DATA || { publications: [], events: [], essays: [] };

  /* 1. Sticky Header Scroll & Mobile Menu */
  const header = document.getElementById("siteHeader");
  const navLinks = document.getElementById("navLinks");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");

  window.addEventListener("scroll", () => {
    if (header) header.classList.toggle("scrolled", window.scrollY > 24);
  }, { passive: true });

  if (mobileMenuBtn && navLinks) {
    mobileMenuBtn.addEventListener("click", () => {
      const open = navLinks.classList.toggle("mobile-open");
      mobileMenuBtn.setAttribute("aria-expanded", String(open));
    });
    navLinks.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        navLinks.classList.remove("mobile-open");
        mobileMenuBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* 2. Toggle Squash — True Dark Mode <-> Editorial Light Mode */
  const themeToggle = document.getElementById("themeToggle");
  const themeIcon = document.getElementById("themeIcon");
  const root = document.documentElement;

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    try { localStorage.setItem("km-theme", theme); } catch (_) {}
    if (themeIcon) {
      themeIcon.innerHTML = theme === "light"
        ? '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>'
        : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    }
  }

  try {
    const saved = localStorage.getItem("km-theme");
    if (saved === "light" || saved === "dark") applyTheme(saved);
  } catch (_) {}

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      if (!reducedMotion) {
        themeToggle.classList.add("squashing");
        setTimeout(() => themeToggle.classList.remove("squashing"), 170);
      }
      const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      applyTheme(next);
    });
  }

  /* 3. Origin-Aware Menu (Profiles) */
  const profilesBtn = document.getElementById("profilesBtn");
  const profilesMenu = document.getElementById("profilesMenu");
  if (profilesBtn && profilesMenu) {
    profilesBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = profilesMenu.classList.toggle("open");
      profilesBtn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => {
      if (!profilesMenu.contains(e.target) && e.target !== profilesBtn) {
        profilesMenu.classList.remove("open");
        profilesBtn.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* 4. Magnetic Buttons */
  if (!reducedMotion && window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".magnetic").forEach((btn) => {
      const inner = btn.querySelector(".magnetic-inner");
      btn.addEventListener("mousemove", (e) => {
        const rect = btn.getBoundingClientRect();
        const dx = (e.clientX - (rect.left + rect.width / 2)) / rect.width;
        const dy = (e.clientY - (rect.top + rect.height / 2)) / rect.height;
        btn.style.transform = `translate(${(dx * 7).toFixed(1)}px, ${(dy * 5).toFixed(1)}px)`;
        if (inner) inner.style.transform = `translate(${(dx * 4).toFixed(1)}px, ${(dy * 3).toFixed(1)}px)`;
      });
      btn.addEventListener("mouseleave", () => {
        btn.style.transform = "";
        if (inner) inner.style.transform = "";
      });
    });
  }

  /* 5. Skeleton Handoff for Images */
  function wireSkeletons(scope) {
    (scope || document).querySelectorAll(".skel-img").forEach((img) => {
      const finish = () => {
        img.classList.add("loaded");
        const wrap = img.closest(".skel-wrap");
        if (wrap) wrap.classList.add("is-loaded");
      };
      if (img.complete && img.naturalWidth > 0) finish();
      else {
        img.addEventListener("load", finish, { once: true });
        img.addEventListener("error", finish, { once: true });
      }
    });
  }
  wireSkeletons(document);

  /* 6. Group-Level Reveal on Scroll */
  const revealEls = document.querySelectorAll(".reveal-group");
  if ("IntersectionObserver" in window && !reducedMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("in-view"));
  }

  /* 7. Dynamic Splash Hero Canvas — Linguistic Syntax & Neural Constellation (>=60fps) */
  const canvas = document.getElementById("heroCanvas");
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nodes = [];
    const NODE_COUNT = 34;
    const pointer = { x: -999, y: -999 };

    function resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initNodes() {
      nodes.length = 0;
      for (let i = 0; i < NODE_COUNT; i++) {
        nodes.push({
          x: Math.random() * (w || 1200),
          y: Math.random() * (h || 700),
          vx: (Math.random() - 0.5) * 0.34,
          vy: (Math.random() - 0.5) * 0.28,
          r: 1.6 + Math.random() * 1.8,
          accent: i % 5 === 0
        });
      }
    }

    function drawFrame() {
      ctx.clearRect(0, 0, w, h);
      const isLight = root.getAttribute("data-theme") === "light";
      const lineRGB = isLight ? "0, 58, 150" : "122, 178, 255";
      const dotAccent = isLight ? "rgba(158, 59, 27, 0.55)" : "rgba(240, 156, 120, 0.65)";
      const dotBase = isLight ? "rgba(0, 58, 150, 0.36)" : "rgba(122, 178, 255, 0.45)";

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!reducedMotion) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > w) n.vx *= -1;
          if (n.y < 0 || n.y > h) n.vy *= -1;
        }
        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dist = Math.hypot(n.x - m.x, n.y - m.y);
          if (dist < 155) {
            const alpha = (1 - dist / 155) * (isLight ? 0.14 : 0.18);
            ctx.strokeStyle = `rgba(${lineRGB}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }
        const pDist = Math.hypot(n.x - pointer.x, n.y - pointer.y);
        if (pDist < 170) {
          ctx.strokeStyle = `rgba(240, 156, 120, ${((1 - pDist / 170) * 0.28).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }
        ctx.fillStyle = n.accent ? dotAccent : dotBase;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reducedMotion) requestAnimationFrame(drawFrame);
    }

    resize();
    initNodes();
    drawFrame();
    window.addEventListener("resize", resize);
    const heroEl = document.getElementById("top");
    if (heroEl && !reducedMotion) {
      heroEl.addEventListener("mousemove", (e) => {
        const rect = canvas.getBoundingClientRect();
        pointer.x = e.clientX - rect.left;
        pointer.y = e.clientY - rect.top;
      });
      heroEl.addEventListener("mouseleave", () => { pointer.x = -999; pointer.y = -999; });
    }
  }

  /* 8. Helper: Tap Pill Glide Positioning */
  function positionSegPill(segEl, pillEl) {
    if (!segEl || !pillEl) return;
    const active = segEl.querySelector(".seg-btn.active");
    if (!active) return;
    pillEl.style.width = active.offsetWidth + "px";
    pillEl.style.transform = `translateX(${active.offsetLeft - 4}px)`;
  }

  /* 9. Publications Explorer (Tap Pill Glide + Multi-Select Chips + Live Count Handoff) */
  const pubListEl = document.getElementById("pubList");
  const pubTypeSeg = document.getElementById("pubTypeSeg");
  const pubSegPill = document.getElementById("pubSegPill");
  const pubSearchInput = document.getElementById("pubSearchInput");
  const pubTopicChips = document.getElementById("pubTopicChips");
  const pubLiveCount = document.getElementById("pubLiveCount");

  let activePubType = "all";
  const selectedTopics = new Set();

  function escHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function matchesPubType(pub, filter) {
    if (filter === "all") return true;
    if (filter === "book") return pub.type === "Book" || pub.type === "Book Chapter";
    if (filter === "article") return pub.type === "Proceedings Article" || pub.type === "Journal Article" || pub.type === "Presentation";
    if (filter === "report") return pub.type === "Technical Report";
    return true;
  }

  function renderPublications() {
    if (!pubListEl) return;
    const q = (pubSearchInput ? pubSearchInput.value : "").trim().toLowerCase();
    const filtered = DATA.publications.filter((p) => {
      if (!matchesPubType(p, activePubType)) return false;
      if (selectedTopics.size > 0) {
        const hasTopic = p.topics.some((t) => selectedTopics.has(t));
        if (!hasTopic) return false;
      }
      if (q) {
        const hay = [p.title, p.authors, p.venue, p.abstract, p.type, p.dateLabel, ...p.topics].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (pubLiveCount) {
      pubLiveCount.textContent = `Showing ${filtered.length} ${filtered.length === 1 ? "work" : "works"}`;
      pubLiveCount.classList.remove("bump");
      void pubLiveCount.offsetWidth;
      pubLiveCount.classList.add("bump");
    }

    if (filtered.length === 0) {
      pubListEl.innerHTML = '<div class="pub-card" style="grid-column:1/-1;"><h3>No matching publications found</h3><p class="pub-abstract">Try clearing a topic filter or searching another keyword.</p></div>';
      return;
    }

    pubListEl.innerHTML = filtered.map((p) => `
      <article class="pub-card" id="${escHtml(p.id)}">
        <div class="pub-meta-row">
          <span class="pub-type">${escHtml(p.type)}</span>
          <span class="pub-year mono">${escHtml(p.dateLabel)}</span>
        </div>
        <h3>${escHtml(p.title)}</h3>
        <div class="pub-authors">${escHtml(p.authors)}</div>
        <div class="pub-venue">${escHtml(p.venue)}</div>
        <p class="pub-abstract">${escHtml(p.abstract)}</p>
        <div class="pub-links">
          ${p.weblink ? `<a class="btn btn-secondary btn-sm" href="${escHtml(p.weblink)}" target="_blank" rel="noopener noreferrer">${escHtml(p.weblinkLabel || "Weblink")} &#8599;</a>` : ""}
          ${p.secondaryLink ? `<a class="btn btn-ghost btn-sm" href="${escHtml(p.secondaryLink)}" target="_blank" rel="noopener noreferrer">${escHtml(p.secondaryLabel || "Link")} &#8599;</a>` : ""}
          ${p.downloadLink ? `<a class="btn btn-ghost btn-sm" href="${escHtml(p.downloadLink)}" target="_blank" rel="noopener noreferrer">Download &#8595;</a>` : ""}
        </div>
      </article>
    `).join("");
  }

  if (pubTypeSeg) {
    pubTypeSeg.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pubTypeSeg.querySelectorAll(".seg-btn").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        activePubType = btn.dataset.type || "all";
        positionSegPill(pubTypeSeg, pubSegPill);
        renderPublications();
      });
    });
    window.addEventListener("resize", () => positionSegPill(pubTypeSeg, pubSegPill));
    setTimeout(() => positionSegPill(pubTypeSeg, pubSegPill), 60);
  }

  if (pubTopicChips) {
    pubTopicChips.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const topic = chip.dataset.topic;
        if (!topic) return;
        if (selectedTopics.has(topic)) {
          selectedTopics.delete(topic);
          chip.classList.remove("selected");
        } else {
          selectedTopics.add(topic);
          chip.classList.add("selected");
        }
        renderPublications();
      });
    });
  }

  if (pubSearchInput) pubSearchInput.addEventListener("input", renderPublications);
  renderPublications();

  /* 10. Interactive Speaking & Events Calendar */
  const calMonthTitle = document.getElementById("calMonthTitle");
  const calDaysGrid = document.getElementById("calDaysGrid");
  const calDetailPanel = document.getElementById("calDetailPanel");
  const calPrevBtn = document.getElementById("calPrevBtn");
  const calNextBtn = document.getElementById("calNextBtn");
  const calJumps = document.getElementById("calJumps");
  const calViewSeg = document.getElementById("calViewSeg");
  const calSegPill = document.getElementById("calSegPill");
  const calendarGridView = document.getElementById("calendarGridView");
  const eventsTimelineView = document.getElementById("eventsTimelineView");
  const eventCatChips = document.getElementById("eventCatChips");

  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  let calYear = 2027;
  let calMonth = 2; // 0-indexed -> March 2027 (SilkRoadNLP 2027!)
  let selectedDateISO = "2027-03-14";
  let activeEventCat = "all";

  function getFilteredEvents() {
    return DATA.events.filter((ev) => activeEventCat === "all" || ev.category === activeEventCat);
  }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function requestDateInForm(isoDate) {
    const dateInput = document.getElementById("bkDate");
    const bookingEl = document.getElementById("booking");
    if (dateInput) {
      dateInput.value = isoDate;
      dateInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    if (bookingEl) bookingEl.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    setTimeout(() => {
      const nameInput = document.getElementById("bkName");
      if (nameInput) nameInput.focus({ preventScroll: true });
    }, 450);
  }

  function renderEventDetail(isoDate) {
    if (!calDetailPanel) return;
    const ev = getFilteredEvents().find((e) => e.date === isoDate);
    if (ev) {
      calDetailPanel.innerHTML = `
        ${ev.image ? `<div class="cal-detail-img skel-wrap"><img class="skel-img" src="${escHtml(ev.image)}" alt="${escHtml(ev.title)}" loading="lazy" /></div>` : ""}
        <span class="event-status ${ev.status === "upcoming" ? "upcoming" : "past"} mono">${ev.status === "upcoming" ? "UPCOMING EVENT" : "VERIFIED ARCHIVE"} · ${escHtml(ev.category)}</span>
        <h3 style="font-size:1.28rem;">${escHtml(ev.title)}</h3>
        <div class="mono" style="font-size:0.84rem;color:var(--accent-sapphire);font-weight:600;">${escHtml(ev.dateDisplay)} · ${escHtml(ev.role)}</div>
        <div style="font-size:0.88rem;color:var(--ink-muted);font-weight:500;">${escHtml(ev.venue)}</div>
        <p style="margin:0;font-size:0.93rem;color:var(--ink-secondary);">${escHtml(ev.description)}</p>
        <div class="pub-links" style="margin-top:6px;">
          <a class="btn btn-primary btn-sm" href="${escHtml(ev.link)}" target="_blank" rel="noopener noreferrer">${escHtml(ev.linkLabel || "Event Details")} &#8599;</a>
          <button class="btn btn-secondary btn-sm" type="button" data-book-date="${escHtml(isoDate)}">Inquire About Similar Talk</button>
        </div>
      `;
      wireSkeletons(calDetailPanel);
    } else {
      const [y, m, d] = isoDate.split("-");
      const pretty = `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`;
      calDetailPanel.innerHTML = `
        <span class="event-status upcoming mono">OPEN FOR INQUIRY</span>
        <h3 style="font-size:1.26rem;">${escHtml(pretty)}</h3>
        <p style="margin:0;font-size:0.94rem;color:var(--ink-secondary);">No public speaking conflict is listed for this date. You can pre-fill this date directly into the executive booking request form to check Dr. Megerdoomian's availability for a keynote, university lecture, workshop, or advisory session.</p>
        <div class="pub-links" style="margin-top:8px;">
          <button class="btn btn-primary btn-sm" type="button" data-book-date="${escHtml(isoDate)}">Request Karine for ${escHtml(pretty)} &rarr;</button>
        </div>
      `;
    }
    const bookBtn = calDetailPanel.querySelector("[data-book-date]");
    if (bookBtn) {
      bookBtn.addEventListener("click", () => requestDateInForm(bookBtn.dataset.bookDate));
    }
  }

  function renderCalendar() {
    if (!calDaysGrid || !calMonthTitle) return;
    calMonthTitle.textContent = `${MONTHS[calMonth]} ${calYear}`;
    const ymKey = `${calYear}-${pad2(calMonth + 1)}`;
    if (calJumps) {
      calJumps.querySelectorAll(".cal-jump").forEach((j) => {
        j.classList.toggle("active", j.dataset.ym === ymKey);
      });
    }

    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const eventsByDate = new Map();
    getFilteredEvents().forEach((ev) => eventsByDate.set(ev.date, ev));

    let html = "";
    for (let i = 0; i < firstDay; i++) {
      html += '<span class="cal-day empty" aria-hidden="true"></span>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calYear}-${pad2(calMonth + 1)}-${pad2(day)}`;
      const ev = eventsByDate.get(iso);
      const cls = ["cal-day", "mono"];
      if (ev) cls.push(ev.status === "upcoming" ? "has-upcoming" : "has-event");
      if (iso === selectedDateISO) cls.push("selected");
      html += `<button class="${cls.join(" ")}" type="button" data-iso="${iso}" aria-label="${MONTHS[calMonth]} ${day}, ${calYear}${ev ? " - " + escHtml(ev.title) : ""}"><span>${day}</span>${ev ? '<span class="cal-dot"></span>' : ""}</button>`;
    }
    calDaysGrid.innerHTML = html;
    calDaysGrid.querySelectorAll("button[data-iso]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedDateISO = btn.dataset.iso;
        renderCalendar();
        renderEventDetail(selectedDateISO);
      });
    });
    renderEventDetail(selectedDateISO);
  }

  function renderTimeline() {
    if (!eventsTimelineView) return;
    const evs = getFilteredEvents();
    eventsTimelineView.innerHTML = evs.map((ev) => `
      <article class="event-row" id="${escHtml(ev.id)}">
        <span class="event-status ${ev.status === "upcoming" ? "upcoming" : "past"} mono">${ev.status === "upcoming" ? "UPCOMING" : "PAST HIGHLIGHT"} · ${escHtml(ev.dateDisplay)}</span>
        <h3 style="font-size:1.08rem;">${escHtml(ev.title)}</h3>
        <div style="font-size:0.84rem;font-weight:600;color:var(--accent-sapphire);">${escHtml(ev.role)} · ${escHtml(ev.venue)}</div>
        <p style="margin:0;font-size:0.88rem;color:var(--ink-secondary);flex:1;">${escHtml(ev.description)}</p>
        <div class="pub-links" style="margin-top:6px;">
          <a class="btn btn-secondary btn-sm" href="${escHtml(ev.link)}" target="_blank" rel="noopener noreferrer">${escHtml(ev.linkLabel)} &#8599;</a>
        </div>
      </article>
    `).join("");
  }

  if (calPrevBtn) {
    calPrevBtn.addEventListener("click", () => {
      calMonth--;
      if (calMonth < 0) { calMonth = 11; calYear--; }
      renderCalendar();
    });
  }
  if (calNextBtn) {
    calNextBtn.addEventListener("click", () => {
      calMonth++;
      if (calMonth > 11) { calMonth = 0; calYear++; }
      renderCalendar();
    });
  }
  if (calJumps) {
    calJumps.querySelectorAll(".cal-jump").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [y, m] = btn.dataset.ym.split("-").map(Number);
        calYear = y;
        calMonth = m - 1;
        const match = getFilteredEvents().find((e) => e.date.startsWith(btn.dataset.ym));
        if (match) selectedDateISO = match.date;
        renderCalendar();
      });
    });
  }
  if (calViewSeg) {
    calViewSeg.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        calViewSeg.querySelectorAll(".seg-btn").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        const isCal = btn.dataset.view === "calendar";
        if (calendarGridView) calendarGridView.hidden = !isCal;
        if (eventsTimelineView) eventsTimelineView.hidden = isCal;
        positionSegPill(calViewSeg, calSegPill);
      });
    });
    window.addEventListener("resize", () => positionSegPill(calViewSeg, calSegPill));
    setTimeout(() => positionSegPill(calViewSeg, calSegPill), 80);
  }
  if (eventCatChips) {
    eventCatChips.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        eventCatChips.querySelectorAll(".filter-chip").forEach((c) => c.classList.remove("selected"));
        chip.classList.add("selected");
        activeEventCat = chip.dataset.cat || "all";
        renderCalendar();
        renderTimeline();
      });
    });
  }
  renderCalendar();
  renderTimeline();

  /* 11. Render Essays Grid */
  const essaysGrid = document.getElementById("essaysGrid");
  if (essaysGrid) {
    essaysGrid.innerHTML = DATA.essays.map((es) => `
      <article class="essay-card" id="${escHtml(es.id)}">
        <div class="essay-thumb skel-wrap">
          <img class="skel-img" src="${escHtml(es.image)}" alt="${escHtml(es.title)}" loading="lazy" />
        </div>
        <div class="essay-body">
          <div class="essay-meta mono">${escHtml(es.date)} · ${escHtml(es.readTime)} · ${escHtml(es.category)}</div>
          <h3>${escHtml(es.title)}</h3>
          <p>${escHtml(es.excerpt)}</p>
          <a class="btn btn-ghost btn-sm" href="${escHtml(es.url)}" target="_blank" rel="noopener noreferrer">Read Essay &#8599;</a>
        </div>
      </article>
    `).join("");
    wireSkeletons(essaysGrid);
  }

  /* 12. Global Site-Wide Search Expand + '/' Shortcut */
  const searchWrap = document.getElementById("globalSearchWrap");
  const searchTrigger = document.getElementById("globalSearchTrigger");
  const searchInput = document.getElementById("globalSearchInput");
  const searchClear = document.getElementById("globalSearchClear");
  const searchPopover = document.getElementById("searchPopover");
  const searchCountLabel = document.getElementById("searchCountLabel");
  const searchResultsList = document.getElementById("searchResultsList");

  const searchIndex = [
    ...DATA.publications.map((p) => ({
      kind: p.type,
      title: p.title,
      sub: `${p.dateLabel} · ${p.venue}`,
      href: "#" + p.id,
      text: [p.title, p.authors, p.venue, p.abstract, ...p.topics].join(" ").toLowerCase()
    })),
    ...DATA.events.map((e) => ({
      kind: "Event · " + e.category,
      title: e.title,
      sub: `${e.dateDisplay} · ${e.venue}`,
      href: "#events",
      dateIso: e.date,
      text: [e.title, e.venue, e.role, e.description, e.category].join(" ").toLowerCase()
    })),
    ...DATA.essays.map((es) => ({
      kind: "Essay · " + es.category,
      title: es.title,
      sub: `${es.date} · ${es.readTime}`,
      href: es.url,
      external: true,
      text: [es.title, es.excerpt, es.category].join(" ").toLowerCase()
    })),
    { kind: "Business", title: "Zoorna AI — Consulting, Agentic Analytics & Evaluation", sub: "Document Intelligence · Mitra · Business Command Center · Rescue Portal", href: "#ventures", text: "zoorna ai business consulting advisory agentic analytics evaluation mitra rescue portal" },
    { kind: "Non-Profit", title: "Zoorna Institute for Language, AI & Society (501(c)(3))", sub: "Multilingual AI · Low-Resource Languages · EIN 33-4870255", href: "#ventures", text: "zoorna institute nonprofit non-profit language ai society mitrascholar silkroadnlp" },
    { kind: "Non-Profit", title: "Artemis House Cat Rescue & Sanctuary (501(c)(3))", sub: "Archer, Florida · FeLV Sanctuary · EIN 88-3007242", href: "#ventures", text: "artemis house sanctuary cat rescue leukemia felv archer florida nonprofit" },
    { kind: "Action", title: "Book Dr. Karine Megerdoomian to Speak", sub: "Keynotes, panels, academic lectures, AI advisory", href: "#booking", text: "book speaking keynote contact form request availability advisory" }
  ];

  function openSearch() {
    if (!searchWrap || !searchInput) return;
    searchWrap.classList.add("open");
    setTimeout(() => searchInput.focus(), 80);
  }
  function closeSearch() {
    if (!searchWrap || !searchPopover) return;
    searchPopover.classList.remove("visible");
    if (!searchInput.value.trim()) searchWrap.classList.remove("open");
  }

  function runGlobalSearch() {
    if (!searchInput || !searchPopover || !searchResultsList) return;
    const q = searchInput.value.trim().toLowerCase();
    searchWrap.classList.toggle("has-value", q.length > 0);
    if (!q) {
      searchPopover.classList.remove("visible");
      return;
    }
    const hits = searchIndex.filter((item) => item.text.includes(q)).slice(0, 10);
    searchPopover.classList.add("visible");
    if (searchCountLabel) searchCountLabel.textContent = `${hits.length} ${hits.length === 1 ? "result" : "results"} for "${searchInput.value.trim()}"`;
    if (hits.length === 0) {
      searchResultsList.innerHTML = '<div class="search-item"><span class="search-item-title">No matches found</span><span class="search-item-sub">Try "Taarof", "SilkRoadNLP", "Zoorna", "Persian", "Armenian", or "MITRE".</span></div>';
      return;
    }
    searchResultsList.innerHTML = hits.map((h) => `
      <a class="search-item" href="${escHtml(h.href)}" ${h.external ? 'target="_blank" rel="noopener noreferrer"' : ""} ${h.dateIso ? `data-jump-date="${escHtml(h.dateIso)}"` : ""}>
        <span class="search-item-meta">${escHtml(h.kind)}</span>
        <span class="search-item-title">${escHtml(h.title)}</span>
        <span class="search-item-sub">${escHtml(h.sub)}</span>
      </a>
    `).join("");
    searchResultsList.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        if (a.dataset.jumpDate) {
          const [y, m] = a.dataset.jumpDate.split("-").map(Number);
          calYear = y; calMonth = m - 1; selectedDateISO = a.dataset.jumpDate;
          renderCalendar();
        }
        searchPopover.classList.remove("visible");
      });
    });
  }

  if (searchTrigger) {
    searchTrigger.addEventListener("click", () => {
      if (searchWrap.classList.contains("open") && !searchInput.value.trim()) closeSearch();
      else openSearch();
    });
  }
  if (searchInput) searchInput.addEventListener("input", runGlobalSearch);
  if (searchClear) {
    searchClear.addEventListener("click", () => {
      searchInput.value = "";
      runGlobalSearch();
      searchInput.focus();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA" && document.activeElement.tagName !== "SELECT") {
      e.preventDefault();
      openSearch();
    } else if (e.key === "Escape") {
      closeSearch();
      if (profilesMenu) profilesMenu.classList.remove("open");
    }
  });
  document.addEventListener("click", (e) => {
    if (searchPopover && searchWrap && !searchPopover.contains(e.target) && !searchWrap.contains(e.target)) {
      closeSearch();
    }
  });

  /* 13. Executive Booking Form — Floating Labels + Inline Checkmarks + Button-to-Progress */
  const bookingForm = document.getElementById("bookingForm");
  const bookingSubmitBtn = document.getElementById("bookingSubmitBtn");
  const bookingProgressBar = document.getElementById("bookingProgressBar");
  const bookingBtnText = document.getElementById("bookingBtnText");
  const bookingStatus = document.getElementById("bookingStatus");

  function validateField(wrap) {
    const input = wrap.querySelector("input, select, textarea");
    if (!input) return true;
    const rule = wrap.dataset.validate;
    const val = input.value.trim();
    let ok = true;
    if (rule === "name") ok = val.length >= 2;
    else if (rule === "email") ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
    else if (rule === "select") ok = val.length > 0;
    else ok = val.length > 0;

    if (rule === "optional") {
      wrap.classList.toggle("valid", val.length > 0);
      wrap.classList.remove("invalid");
      return true;
    }
    wrap.classList.toggle("valid", ok);
    wrap.classList.toggle("invalid", !ok && val.length > 0);
    return ok;
  }

  if (bookingForm) {
    bookingForm.querySelectorAll(".float-field").forEach((wrap) => {
      const input = wrap.querySelector("input, select, textarea");
      if (!input) return;
      input.addEventListener("input", () => validateField(wrap));
      input.addEventListener("change", () => validateField(wrap));
    });

    bookingForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (bookingStatus) { bookingStatus.textContent = ""; bookingStatus.className = "form-status"; }

      let allValid = true;
      bookingForm.querySelectorAll(".float-field").forEach((wrap) => {
        const rule = wrap.dataset.validate;
        if (rule !== "optional") {
          const ok = validateField(wrap);
          if (!ok) {
            wrap.classList.add("invalid");
            allValid = false;
          }
        }
      });

      const consentEl = document.getElementById("bkConsent");
      if (!consentEl || !consentEl.checked) allValid = false;

      if (!allValid) {
        bookingForm.classList.remove("shake");
        void bookingForm.offsetWidth;
        bookingForm.classList.add("shake");
        if (bookingStatus) {
          bookingStatus.textContent = "Please complete all required fields (*) and confirm the privacy acknowledgment.";
          bookingStatus.className = "form-status error";
        }
        return;
      }

      // Button-to-Progress micro-interaction
      bookingSubmitBtn.disabled = true;
      bookingSubmitBtn.classList.remove("done");
      bookingSubmitBtn.classList.add("loading");
      if (bookingProgressBar) bookingProgressBar.style.width = "32%";
      if (bookingBtnText) bookingBtnText.textContent = "Submitting request · 32%";

      const fd = new FormData(bookingForm);
      const payload = {
        name: fd.get("name"),
        email: fd.get("email"),
        organization: fd.get("organization"),
        engagementType: fd.get("engagementType"),
        targetDate: fd.get("targetDate"),
        format: fd.get("format"),
        budget: fd.get("budget"),
        notes: fd.get("notes"),
        consent: Boolean(consentEl && consentEl.checked),
        website: fd.get("website")
      };

      try {
        if (bookingProgressBar) bookingProgressBar.style.width = "72%";
        if (bookingBtnText) bookingBtnText.textContent = "Confirming delivery · 72%";

        const res = await fetch("/api/booking-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Unable to submit request.");
        }

        if (bookingProgressBar) bookingProgressBar.style.width = "100%";
        if (bookingBtnText) bookingBtnText.textContent = "✓ Request Received";
        bookingSubmitBtn.classList.remove("loading");
        bookingSubmitBtn.classList.add("done");

        if (bookingStatus) {
          bookingStatus.innerHTML = `<strong>Confirmed</strong> — Reference <span class="mono">${escHtml(data.referenceId)}</span>. Thank you; Dr. Megerdoomian's team will follow up shortly.`;
          bookingStatus.className = "form-status success";
        }
        bookingForm.reset();
        bookingForm.querySelectorAll(".float-field").forEach((w) => w.classList.remove("valid", "invalid"));
        setTimeout(() => {
          bookingSubmitBtn.disabled = false;
          bookingSubmitBtn.classList.remove("done");
          if (bookingProgressBar) bookingProgressBar.style.width = "0%";
          if (bookingBtnText) bookingBtnText.textContent = "Submit Another Request";
        }, 4200);
      } catch (err) {
        bookingSubmitBtn.disabled = false;
        bookingSubmitBtn.classList.remove("loading");
        if (bookingProgressBar) bookingProgressBar.style.width = "0%";
        if (bookingBtnText) bookingBtnText.textContent = "Submit Booking Request";
        if (bookingStatus) {
          bookingStatus.textContent = err.message || "Submission failed. Please try again.";
          bookingStatus.className = "form-status error";
        }
      }
    });
  }

  /* 14. 30-Second Executive Splash Video Controls */
  const splashVideo = document.getElementById("splashVideo");
  const vidPlayBtn = document.getElementById("vidPlayBtn");
  const vidMuteBtn = document.getElementById("vidMuteBtn");
  const vidReplayBtn = document.getElementById("vidReplayBtn");
  const vidTimecode = document.getElementById("vidTimecode");

  if (splashVideo) {
    // Autoplay silently when in view (respects reduced motion)
    if (!reducedMotion && "IntersectionObserver" in window) {
      const vio = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            splashVideo.play().catch(() => {});
          } else {
            splashVideo.pause();
          }
        });
      }, { threshold: 0.35 });
      vio.observe(splashVideo);
    }

    const syncPlayLabel = () => {
      if (vidPlayBtn) vidPlayBtn.textContent = splashVideo.paused ? "Play Video" : "Pause";
    };
    splashVideo.addEventListener("play", syncPlayLabel);
    splashVideo.addEventListener("pause", syncPlayLabel);
    splashVideo.addEventListener("timeupdate", () => {
      if (!vidTimecode) return;
      const cur = Math.floor(splashVideo.currentTime || 0);
      const dur = Math.floor(splashVideo.duration || 30);
      vidTimecode.textContent = `00:${String(cur).padStart(2, "0")} / 00:${String(dur).padStart(2, "0")}`;
    });

    if (vidPlayBtn) {
      vidPlayBtn.addEventListener("click", () => {
        if (splashVideo.paused) splashVideo.play().catch(() => {});
        else splashVideo.pause();
      });
    }
    if (vidMuteBtn) {
      vidMuteBtn.addEventListener("click", () => {
        splashVideo.muted = !splashVideo.muted;
        vidMuteBtn.textContent = splashVideo.muted ? "Unmute Audio" : "Mute Audio";
      });
    }
    if (vidReplayBtn) {
      vidReplayBtn.addEventListener("click", () => {
        splashVideo.currentTime = 0;
        splashVideo.play().catch(() => {});
      });
    }
    document.querySelectorAll(".chapter-btn[data-seek]").forEach((btn) => {
      btn.addEventListener("click", () => {
        splashVideo.currentTime = Number(btn.dataset.seek) || 0;
        splashVideo.play().catch(() => {});
      });
    });
  }

})();
