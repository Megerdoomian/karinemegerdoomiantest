// Dr. Karine Megerdoomian Showcase — Unified Finder, Collapsible Directory, Unmuted Video, Calendar, Contact & Booking
(function () {
  "use strict";

  let customEventsActive = false;
  const DATA = window.KM_DATA || { publications: [], events: [], essays: [] };

  const escapeHtml = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function shortSentence(text, maxLen) {
    const clean = String(text || "").trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut) + "…";
  }

  // ==================== 1. THEME TOGGLE (Original Light Palette ALWAYS Default) ====================
  const themeBtn = document.getElementById("themeToggleBtn");
  const savedTheme = localStorage.getItem("km_theme_v2");
  if (savedTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("km_theme_v2", "light");
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("km_theme_v2", "dark");
      }
    });
  }

  // ==================== 2. COLLAPSIBLE ACCORDION SECTIONS ====================
  const sections = Array.from(document.querySelectorAll(".acc-section"));
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileDrawer = document.getElementById("mobileDrawer");

  function closeMobileDrawer() {
    if (mobileDrawer) {
      mobileDrawer.classList.remove("is-open");
      if (mobileMenuBtn) mobileMenuBtn.setAttribute("aria-expanded", "false");
    }
  }

  function setSectionOpen(sectionEl, open) {
    if (!sectionEl) return;
    const btn = sectionEl.querySelector(".acc-trigger");
    sectionEl.classList.toggle("is-open", open);
    if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function openSectionById(id, shouldScroll) {
    const el = document.getElementById(id);
    if (!el) return;
    setSectionOpen(el, true);
    if (shouldScroll) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  sections.forEach((sec) => {
    const trigger = sec.querySelector(".acc-trigger");
    if (!trigger) return;
    trigger.addEventListener("click", () => {
      const isOpen = sec.classList.contains("is-open");
      setSectionOpen(sec, !isOpen);
    });
  });

  const expandAllBtn = document.getElementById("expandAllBtn");
  const collapseAllBtn = document.getElementById("collapseAllBtn");
  if (expandAllBtn) {
    expandAllBtn.addEventListener("click", () => sections.forEach((s) => setSectionOpen(s, true)));
  }
  if (collapseAllBtn) {
    collapseAllBtn.addEventListener("click", () => sections.forEach((s) => setSectionOpen(s, false)));
  }

  document.querySelectorAll("[data-open-acc]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetId = link.getAttribute("data-open-acc");
      if (targetId) {
        e.preventDefault();
        openSectionById(targetId, true);
        closeMobileDrawer();
      }
    });
  });

  const exploreWorkBtn = document.getElementById("exploreWorkBtn");
  if (exploreWorkBtn) {
    exploreWorkBtn.addEventListener("click", () => {
      setSectionOpen(document.getElementById("books"), true);
      setSectionOpen(document.getElementById("research"), true);
    });
  }

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener("click", () => {
      const open = mobileDrawer.classList.toggle("is-open");
      mobileMenuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // ==================== 3. SPLASH VIDEO (UNMUTED BY DEFAULT, NATURAL PACE) ====================
  const video = document.getElementById("splashVideo");
  const overlay = document.getElementById("videoPlayOverlay");
  const timecode = document.getElementById("vidTimecode");
  const chapPills = Array.from(document.querySelectorAll(".chap-pill"));

  const fmtTime = (sec) => {
    const total = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  };

  if (video) {
    video.muted = false;
    video.volume = 1.0;

    const startUnmuted = (seekSec) => {
      video.muted = false;
      video.volume = 1.0;
      if (typeof seekSec === "number") {
        video.currentTime = seekSec;
      }
      const p = video.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    };

    if (overlay) {
      overlay.addEventListener("click", () => startUnmuted());
    }

    video.addEventListener("play", () => {
      if (overlay) overlay.classList.add("is-hidden");
    });

    video.addEventListener("ended", () => {
      if (overlay) overlay.classList.remove("is-hidden");
    });

    video.addEventListener("loadedmetadata", () => {
      if (timecode && isFinite(video.duration) && video.duration > 0) {
        timecode.textContent = "00:00 / " + fmtTime(video.duration);
      }
    });

    video.addEventListener("timeupdate", () => {
      const t = video.currentTime || 0;
      if (timecode) {
        const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : 62;
        timecode.textContent = fmtTime(t) + " / " + fmtTime(dur);
      }
      let activeIdx = 0;
      chapPills.forEach((btn, idx) => {
        const s = Number(btn.getAttribute("data-seek") || 0);
        if (t >= s) activeIdx = idx;
      });
      chapPills.forEach((btn, idx) => btn.classList.toggle("is-active", idx === activeIdx));
    });

    chapPills.forEach((btn) => {
      btn.addEventListener("click", () => {
        const seek = Number(btn.getAttribute("data-seek") || 0);
        startUnmuted(seek);
      });
    });
  }

  // ==================== 4. UNIFIED SEARCH & FILTER BAR (ABOVE EXPLORE BY TOPIC) ====================
  const ufInput = document.getElementById("unifiedSearchInput");
  const ufSort = document.getElementById("unifiedSortSelect");
  const ufClearBtn = document.getElementById("unifiedClearBtn");
  const ufClearInlineBtn = document.getElementById("unifiedClearInlineBtn");
  const ufCatPills = Array.from(document.querySelectorAll("[data-uf-cat]"));
  const ufTopicPills = Array.from(document.querySelectorAll("[data-uf-topic]"));
  const ufResultsWrap = document.getElementById("unifiedResultsWrap");
  const ufResultsCount = document.getElementById("unifiedResultsCount");
  const ufResultsGrid = document.getElementById("unifiedResultsGrid");

  const todayIso = new Date().toISOString().slice(0, 10);

  function inferThemes(text) {
    const s = String(text || "").toLowerCase();
    const themes = [];
    if (/\bai\b|llm|language model|machine learning|neural|mitre|zoorna ai|responsible ai|benchmark/.test(s)) {
      themes.push("AI & LLMs");
    }
    if (/syntax|predicate|verb|morphology|fractal|linguistic|grammar|pedagogy|locatum/.test(s)) {
      themes.push("Linguistics & Syntax");
    }
    if (/taarof|cultur|pragmatic|hesitate|politeness|society|women|feminno/.test(s)) {
      themes.push("Culture & Taarof");
    }
    if (/persian|kurdish|armenian|tajik|iranian|multilingual|low-resource|underrepresented|silkroad/.test(s)) {
      themes.push("Multilingual & Low-Resource");
    }
    if (/non-profit|501\(c\)|sovereignty|institute|mitra|sanctuary|silkroadnlp|community/.test(s)) {
      themes.push("Non-Profit & Sovereignty");
    }
    return themes.length ? themes : ["AI & LLMs"];
  }

  function parseApproxDate(dateStr, yearFallback) {
    if (!dateStr) return (yearFallback || "2020") + "-01-01";
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    const d = Date.parse(dateStr);
    if (!isNaN(d)) return new Date(d).toISOString().slice(0, 10);
    const m = String(dateStr).match(/\d{4}/);
    return (m ? m[0] : (yearFallback || "2020")) + "-01-01";
  }

  function buildUnifiedCatalog() {
    const items = [];

    // Events, Talks, Press from DATA.events
    (DATA.events || []).forEach((ev) => {
      const catRaw = String(ev.category || "");
      let format = "Events";
      if (/keynote|talk|lecture/i.test(catRaw)) format = "Talks & Keynotes";
      else if (/media|press/i.test(catRaw)) format = "Media & Press";
      else if (/book/i.test(catRaw)) format = "Books";

      const iso = parseApproxDate(ev.date);
      const isUpcoming = customEventsActive ? eventIsUpcoming(ev) : (iso >= todayIso || ev.status === "upcoming");
      const hay = [ev.title, ev.venue, ev.role, ev.description, ev.category].join(" ");
      items.push({
        id: ev.id,
        title: ev.title,
        format,
        formats: format === "Talks & Keynotes" ? ["Talks & Keynotes", "Events"] : [format, "Events"],
        dateIso: iso,
        dateLabel: ev.dateDisplay || ev.date,
        isUpcoming,
        meta: ev.venue || ev.role || "",
        summary: ev.description || "",
        link: ev.link || "",
        linkLabel: ev.linkLabel || "View Details",
        themes: inferThemes(hay),
        searchHay: hay.toLowerCase(),
      });
    });

    // Verified Recorded Talks on YouTube
    const recordedTalks = [
      {
        id: "talk-yt-locatum",
        title: "Recorded Lecture: Locatum Constructions & Persian Complex Predicates",
        format: "Talks & Keynotes",
        formats: ["Talks & Keynotes", "Media & Press"],
        dateIso: "2019-04-18",
        dateLabel: "April 18, 2019",
        isUpcoming: false,
        meta: "Recorded Academic Podium Lecture · YouTube",
        summary: "Full podium lecture analyzing boundedness, denominal verbs, and complex predicate composition across English and Persian.",
        link: "https://www.youtube.com/watch?v=zuj9JZI3fsE",
        linkLabel: "Watch Lecture (YouTube)",
      },
      {
        id: "talk-yt-toronto",
        title: "University of Toronto Lecture: Linguistic Data-Driven Approach to Persian Language Pedagogy",
        format: "Talks & Keynotes",
        formats: ["Talks & Keynotes", "Events", "Media & Press"],
        dateIso: "2023-01-14",
        dateLabel: "January 14, 2023",
        isUpcoming: false,
        meta: "Virtual Lecture Series · University of Toronto & Roshan Cultural Heritage Institute",
        summary: "Invited lecture presenting a practical, corpus-informed framework for teaching Persian compound verbs and linguistic structure.",
        link: "https://www.youtube.com/watch?v=qN9VSV7y7ZY",
        linkLabel: "Watch Lecture (YouTube)",
      },
    ];
    recordedTalks.forEach((t) => {
      const hay = [t.title, t.meta, t.summary].join(" ");
      items.push({ ...t, themes: inferThemes(hay), searchHay: hay.toLowerCase() });
    });

    // Research & Publications from DATA.publications
    (DATA.publications || []).forEach((p) => {
      const isBook = /book/i.test(p.type || "");
      const format = isBook ? "Books" : "Research";
      const iso = parseApproxDate(p.dateLabel || String(p.year || "2020"), p.year);
      const hay = [p.title, p.authors, p.venue, p.abstract, p.type, p.year, ...(p.topics || [])].join(" ");
      items.push({
        id: "pub-" + (p.id || p.title),
        title: p.title,
        format,
        formats: isBook ? ["Books", "Research"] : ["Research"],
        dateIso: iso,
        dateLabel: String(p.dateLabel || p.year || ""),
        isUpcoming: false,
        meta: p.venue || p.type || "",
        summary: p.abstract || "",
        link: p.weblink || p.secondaryLink || "",
        linkLabel: p.weblinkLabel || "View Paper",
        themes: inferThemes(hay),
        searchHay: hay.toLowerCase(),
      });
    });

    // Essays from DATA.essays
    (DATA.essays || []).forEach((es) => {
      const iso = parseApproxDate(es.date);
      const hay = [es.title, es.category, es.excerpt, es.date].join(" ");
      items.push({
        id: es.id,
        title: es.title,
        format: "Essays",
        formats: ["Essays", "Media & Press"],
        dateIso: iso,
        dateLabel: es.date || "",
        isUpcoming: false,
        meta: (es.category || "Essay") + (es.readTime ? " · " + es.readTime : ""),
        summary: es.excerpt || "",
        link: es.url || "",
        linkLabel: "Read Essay",
        themes: inferThemes(hay),
        searchHay: hay.toLowerCase(),
      });
    });

    return items;
  }

  let unifiedCatalog = buildUnifiedCatalog();
  let ufActiveCat = "ALL";
  let ufActiveTopic = "ALL";

  function renderUnifiedResults() {
    if (!ufResultsWrap || !ufResultsGrid) return;
    const q = (ufInput ? ufInput.value : "").trim().toLowerCase();
    const sortMode = ufSort ? ufSort.value : "newest";
    const isFiltering = q !== "" || ufActiveCat !== "ALL" || ufActiveTopic !== "ALL";

    if (ufClearBtn) ufClearBtn.hidden = !isFiltering;
    if (!isFiltering) {
      ufResultsWrap.hidden = true;
      ufResultsGrid.innerHTML = "";
      return;
    }

    let matches = unifiedCatalog.filter((item) => {
      if (ufActiveCat !== "ALL" && !item.formats.includes(ufActiveCat)) return false;
      if (ufActiveTopic !== "ALL" && !item.themes.includes(ufActiveTopic)) return false;
      if (q && !item.searchHay.includes(q)) return false;
      return true;
    });

    matches = matches.slice().sort((a, b) => {
      if (sortMode === "az") return a.title.localeCompare(b.title);
      if (sortMode === "upcoming") {
        if (a.isUpcoming !== b.isUpcoming) return a.isUpcoming ? -1 : 1;
        if (a.isUpcoming && b.isUpcoming) return a.dateIso.localeCompare(b.dateIso);
        return b.dateIso.localeCompare(a.dateIso);
      }
      return b.dateIso.localeCompare(a.dateIso);
    });

    ufResultsWrap.hidden = false;
    if (ufResultsCount) {
      ufResultsCount.textContent =
        "Showing " + matches.length + (matches.length === 1 ? " matching item" : " matching items");
    }

    if (!matches.length) {
      ufResultsGrid.innerHTML =
        '<div class="expand-card" style="grid-column:1/-1;"><p class="card-intro">No events, media, talks, or works matched those filters. Try clearing one filter or broadening your search.</p></div>';
      return;
    }

    ufResultsGrid.innerHTML = matches
      .map((item) => {
        return (
          '<article class="expand-card">' +
          '<div class="card-kicker">' +
          '<span class="uf-badge">' + escapeHtml(item.format) + "</span>" +
          (item.isUpcoming ? '<span class="uf-badge is-upcoming">Upcoming</span>' : "") +
          '<span class="mono">' + escapeHtml(item.dateLabel) + "</span>" +
          "</div>" +
          '<h3 class="card-title">' + escapeHtml(item.title) + "</h3>" +
          '<p class="card-intro">' + escapeHtml(shortSentence(item.summary || item.meta, 115)) + "</p>" +
          '<details class="item-details">' +
          "<summary>Read more &amp; open link</summary>" +
          '<div class="item-details-body">' +
          (item.meta ? "<p><strong>Venue / Source:</strong> " + escapeHtml(item.meta) + "</p>" : "") +
          (item.summary ? "<p>" + escapeHtml(item.summary) + "</p>" : "") +
          (item.link
            ? '<div class="item-links"><a class="btn btn-secondary btn-sm" href="' +
              escapeHtml(item.link) +
              '" target="_blank" rel="noopener">' +
              escapeHtml(item.linkLabel) +
              " &rarr;</a></div>"
            : "") +
          "</div></details></article>"
        );
      })
      .join("");
  }

  function clearUnifiedFilters() {
    if (ufInput) ufInput.value = "";
    ufActiveCat = "ALL";
    ufActiveTopic = "ALL";
    if (ufSort) ufSort.value = "newest";
    ufCatPills.forEach((p) => p.classList.toggle("is-active", p.getAttribute("data-uf-cat") === "ALL"));
    ufTopicPills.forEach((p) => p.classList.toggle("is-active", p.getAttribute("data-uf-topic") === "ALL"));
    renderUnifiedResults();
  }

  if (ufInput) ufInput.addEventListener("input", renderUnifiedResults);
  if (ufSort) ufSort.addEventListener("change", renderUnifiedResults);
  if (ufClearBtn) ufClearBtn.addEventListener("click", clearUnifiedFilters);
  if (ufClearInlineBtn) ufClearInlineBtn.addEventListener("click", clearUnifiedFilters);

  ufCatPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      ufActiveCat = pill.getAttribute("data-uf-cat") || "ALL";
      ufCatPills.forEach((b) => b.classList.toggle("is-active", b === pill));
      renderUnifiedResults();
    });
  });

  ufTopicPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      ufActiveTopic = pill.getAttribute("data-uf-topic") || "ALL";
      ufTopicPills.forEach((b) => b.classList.toggle("is-active", b === pill));
      renderUnifiedResults();
    });
  });

  // ==================== 5. PUBLICATIONS ARCHIVE (HIDDEN BY DEFAULT + HIDE ALL / SHOW ALL) ====================
  const pubListEl = document.getElementById("publicationsList");
  const pubSearchInput = document.getElementById("pubSearchInput");
  const pubFilterPills = Array.from(document.querySelectorAll("[data-pub-type]"));
  const pubCountPill = document.getElementById("pubCountPill");
  const pubToggleAllBtn = document.getElementById("pubToggleAllBtn");
  let activePubType = "ALL";
  let activePubTopic = "ALL";
  let customWorksActive = false;
  let pubShowAll = false; // Default to hidden per user request

  function renderPublications() {
    if (!pubListEl) return;
    const totalPubs = (DATA.publications || []).length;
    const q = (pubSearchInput ? pubSearchInput.value : "").trim().toLowerCase();
    const isFiltering = q !== "" || activePubType !== "ALL" || activePubTopic !== "ALL";
    const shouldDisplay = pubShowAll || isFiltering;

    if (pubToggleAllBtn) {
      pubToggleAllBtn.textContent = shouldDisplay ? "Hide All" : "Show All (" + totalPubs + ")";
    }

    if (!shouldDisplay) {
      if (pubCountPill) pubCountPill.textContent = totalPubs + " Works";
      pubListEl.innerHTML =
        '<div class="pub-hidden-prompt">' +
        "<span><strong>" + totalPubs + " works archived</strong> — search, pick a filter above, or tap <em>Show All</em> to browse.</span>" +
        '<button class="btn btn-secondary btn-sm" type="button" id="pubPromptShowBtn">Show All (' + totalPubs + ")</button>" +
        "</div>";
      const promptBtn = document.getElementById("pubPromptShowBtn");
      if (promptBtn) {
        promptBtn.addEventListener("click", () => {
          pubShowAll = true;
          renderPublications();
        });
      }
      return;
    }

    const filtered = (DATA.publications || []).filter((p) => {
      if (activePubType !== "ALL") {
        if (activePubType === "Book" && !/book/i.test(p.type)) return false;
        if (activePubType !== "Book" && p.type !== activePubType) return false;
      }
      if (activePubTopic !== "ALL" && !(p.topics || []).includes(activePubTopic)) return false;
      if (!q) return true;
      const hay = [p.title, p.authors, p.venue, p.abstract, p.type, p.year, ...(p.topics || [])]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    if (pubCountPill) {
      pubCountPill.textContent = filtered.length + (filtered.length === 1 ? " Work" : " Works");
    }

    if (!filtered.length) {
      pubListEl.innerHTML =
        '<div class="expand-card"><p class="card-intro">No publications match your current filter. Try clearing the search box or tapping Hide All.</p></div>';
      return;
    }

    pubListEl.innerHTML = filtered
      .map((p) => {
        const intro = shortSentence(p.abstract, 135);
        const topics = (p.topics || [])
          .map((t) => '<span class="tag-pill">' + escapeHtml(t) + "</span>")
          .join("");
        const links = [];
        if (p.weblink) {
          links.push(
            '<a class="btn btn-primary btn-sm" href="' +
              escapeHtml(p.weblink) +
              '" target="_blank" rel="noopener">' +
              escapeHtml(p.weblinkLabel || "View Paper") +
              " &rarr;</a>"
          );
        }
        if (p.secondaryLink) {
          links.push(
            '<a class="btn btn-secondary btn-sm" href="' +
              escapeHtml(p.secondaryLink) +
              '" target="_blank" rel="noopener">' +
              escapeHtml(p.secondaryLabel || "Preprint") +
              "</a>"
          );
        }
        const workImage = customWorksActive ? itemImage(p) : "";
        const workImageHtml = workImage
          ? '<img class="work-cover" src="' + escapeHtml(workImage) + '" alt="' + escapeHtml(p.title) + '" loading="lazy" />'
          : "";
        return (
          '<article class="expand-card">' +
          (workImage ? '<div class="expand-card-row">' + workImageHtml + "<div class=\"work-card-content\">" : "") +
          '<div class="card-kicker"><span class="mono">' +
          escapeHtml(p.dateLabel || p.year) +
          "</span><span>" +
          escapeHtml(p.type) +
          "</span>" + (customWorksActive && p.featured ? '<span class="badge-sage">Featured</span>' : "") + "</div>" +
          '<h3 class="card-title">' +
          escapeHtml(p.title) +
          "</h3>" +
          '<p class="card-intro">' +
          escapeHtml(intro) +
          "</p>" +
          (workImage ? "</div></div>" : "") +
          '<details class="item-details">' +
          "<summary>Expand full abstract, authors &amp; links</summary>" +
          '<div class="item-details-body">' +
          "<p><strong>Authors:</strong> " +
          escapeHtml(p.authors) +
          "</p>" +
          "<p><strong>Venue:</strong> " +
          escapeHtml(p.venue) +
          "</p>" +
          "<p>" +
          escapeHtml(p.abstract) +
          "</p>" +
          (topics ? '<div class="tag-row">' + topics + "</div>" : "") +
          (links.length ? '<div class="item-links">' + links.join("") + "</div>" : "") +
          "</div></details></article>"
        );
      })
      .join("");
  }

  if (pubToggleAllBtn) {
    pubToggleAllBtn.addEventListener("click", () => {
      const q = (pubSearchInput ? pubSearchInput.value : "").trim();
      const currentlyShowing = pubShowAll || q !== "" || activePubType !== "ALL" || activePubTopic !== "ALL";
      if (currentlyShowing) {
        pubShowAll = false;
        activePubType = "ALL";
        activePubTopic = "ALL";
        const topicFilter = document.getElementById("pubTopicFilter");
        if (topicFilter) topicFilter.value = "ALL";
        if (pubSearchInput) pubSearchInput.value = "";
        pubFilterPills.forEach((b) => b.classList.toggle("is-active", b.getAttribute("data-pub-type") === "ALL"));
      } else {
        pubShowAll = true;
      }
      renderPublications();
    });
  }

  pubFilterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      activePubType = pill.getAttribute("data-pub-type") || "ALL";
      pubFilterPills.forEach((b) => b.classList.toggle("is-active", b === pill));
      if (activePubType === "ALL" && !(pubSearchInput && pubSearchInput.value.trim())) {
        // Clicking "All" while hidden shows all so the pill feels responsive
        pubShowAll = true;
      }
      renderPublications();
    });
  });

  if (pubSearchInput) {
    pubSearchInput.addEventListener("input", renderPublications);
  }
  renderPublications();

  // ==================== 6. CONTACT & BOOKING TAB SWITCHER ====================
  const tabContact = document.getElementById("tabContact");
  const tabBooking = document.getElementById("tabBooking");
  const paneContact = document.getElementById("paneContact");
  const paneBooking = document.getElementById("paneBooking");

  function switchInquiryTab(tabName) {
    if (tabName === "booking" && tabBooking && tabBooking.hidden && tabContact && !tabContact.hidden) tabName = "contact";
    if (tabName !== "booking" && tabContact && tabContact.hidden && tabBooking && !tabBooking.hidden) tabName = "booking";
    const isBooking = tabName === "booking";
    if (tabContact) {
      tabContact.classList.toggle("is-active", !isBooking);
      tabContact.setAttribute("aria-selected", !isBooking ? "true" : "false");
    }
    if (tabBooking) {
      tabBooking.classList.toggle("is-active", isBooking);
      tabBooking.setAttribute("aria-selected", isBooking ? "true" : "false");
    }
    if (paneContact) paneContact.hidden = isBooking;
    if (paneBooking) paneBooking.hidden = !isBooking;
  }

  document.querySelectorAll("[data-switch-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchInquiryTab(btn.getAttribute("data-switch-tab"));
    });
  });

  document.querySelectorAll("[data-inquiry-tab]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetTab = link.getAttribute("data-inquiry-tab");
      if (targetTab) {
        e.preventDefault();
        switchInquiryTab(targetTab);
        closeMobileDrawer();
        const sec = document.getElementById("contact-section");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  // Respect URL hash on load (and on hash changes), expanding the matching collapsible section.
  const HASH_ALIASES = {
    "section-about": "about",
    "section-books": "books",
    "section-research": "research",
    "section-ventures": "business",
    "section-business": "business",
    "section-nonprofit": "nonprofit",
    "section-events": "events",
    "section-essays": "essays",
    "hero": "top",
    "booking-section": "booking",
    "contact": "contact-section"
  };
  const CHILD_PARENT = {
    "book-predicate-composition": "books",
    "book-persian-pedagogy": "books",
    "book-heritage-l2": "books",
    "book-oxford-handbook": "books",
    "zoorna-institute": "nonprofit",
    "mitra-scholar": "nonprofit",
    "artemis-house": "nonprofit"
  };

  function revealHashTarget() {
    let id = "";
    try {
      id = decodeURIComponent((window.location.hash || "").slice(1));
    } catch (_) {
      id = (window.location.hash || "").slice(1);
    }
    if (!id) return;
    id = HASH_ALIASES[id] || id;

    if (id === "booking" || id === "contact-section") {
      switchInquiryTab(id === "booking" ? "booking" : "contact");
      const sec = document.getElementById("contact-section");
      if (sec && window.location.hash !== "#booking") {
        requestAnimationFrame(() => sec.scrollIntoView({ behavior: "smooth", block: "start" }));
      } else if (sec) {
        requestAnimationFrame(() => sec.scrollIntoView({ behavior: "smooth", block: "start" }));
      }
      return;
    }

    const parentId = CHILD_PARENT[id];
    if (parentId) setSectionOpen(document.getElementById(parentId), true);

    const el = document.getElementById(id);
    if (!el) return;
    if (el.classList.contains("acc-section")) {
      setSectionOpen(el, true);
    } else {
      const owner = el.closest(".acc-section");
      if (owner) setSectionOpen(owner, true);
      const details = el.querySelector("details");
      if (details) details.open = true;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
    });
  }

  revealHashTarget();
  window.addEventListener("hashchange", revealHashTarget);

  // ==================== 7. SPEAKING & EVENTS CALENDAR (NEXT 3 UPCOMING + EXPANDABLE PAST EVENTS) ====================
  const calGrid = document.getElementById("calGrid");
  const calMonthLabel = document.getElementById("calMonthLabel");
  const calPrevBtn = document.getElementById("calPrevBtn");
  const calNextBtn = document.getElementById("calNextBtn");
  const eventsListEl = document.getElementById("eventsList");
  const bkDateInput = document.getElementById("bkDate");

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

  let calYear = 2027;
  let calMonth = 2; // March 2027 (SilkRoadNLP 2027 · Athens)
  let calendarNavigated = false;

  function localTodayIso() {
    const n = new Date();
    return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0");
  }
  function itemImage(item) {
    if (!item) return "";
    if (item.imageUrl !== undefined) return item.imageUrl || "";
    return item.image || "";
  }
  function eventIsUpcoming(ev) {
    if (customEventsActive && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || ""))) {
      return ev.date >= localTodayIso();
    }
    return Boolean((ev.date && ev.date >= todayIso) || ev.status === "upcoming");
  }
  function setCalendarDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return false;
    calYear = Number(iso.slice(0, 4));
    calMonth = Number(iso.slice(5, 7)) - 1;
    return true;
  }
  function focusCalendarOnEvents() {
    if (calendarNavigated) return;
    const events = (DATA.events || []).filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || "")));
    const upcoming = events.filter(eventIsUpcoming).sort((x, y) => x.date.localeCompare(y.date));
    function recency(e) {
      if (e.calendarUpdatedAt) return Date.parse(e.calendarUpdatedAt) || 0;
      const m = /^ev-(\d{13})$/.exec(String(e.id || ""));
      return m ? Number(m[1]) : 0;
    }
    const recent = events.filter((e) => recency(e) > 0).sort((x, y) => recency(y) - recency(x))[0];
    const chosen = recent || upcoming[0];
    if (chosen) setCalendarDate(chosen.date);
  }

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  let eventDatesSet = new Set((DATA.events || []).map((ev) => ev.date));

  function prefillBookingDate(isoDate) {
    switchInquiryTab("booking");
    if (bkDateInput && isoDate) bkDateInput.value = isoDate;
    const sec = document.getElementById("contact-section");
    if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    if (bkDateInput && !isoDate) bkDateInput.focus();
  }

  let selectedCalendarDate = "";

  function closeSelectedCalendarDay() {
    const previous = selectedCalendarDate;
    selectedCalendarDate = "";
    renderSelectedCalendarDay();
    Array.from(calGrid.querySelectorAll("[data-cal-date]")).forEach((btn) => {
      if (btn.getAttribute("data-cal-date") === previous) btn.focus({ preventScroll: true });
    });
  }

  function calendarEventIcon(category) {
    const c = String(category || "").toLowerCase();
    let path = '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>';
    if (/podcast|media|interview|radio/.test(c)) path = '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>';
    else if (/keynote|talk|lecture|workshop/.test(c)) path = '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5M3 17l9 5 9-5"/>';
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }

  function renderSelectedCalendarDay() {
    if (!calGrid) return;
    const box = calGrid.closest(".calendar-box");
    if (!box) return;
    let details = document.getElementById("calSelectedDay");
    if (!details) {
      details = document.createElement("div");
      details.id = "calSelectedDay";
      details.className = "cal-selected-day";
      details.tabIndex = -1;
      details.setAttribute("role", "region");
      details.setAttribute("aria-label", "Selected day events");
      details.setAttribute("aria-live", "polite");
      calGrid.insertAdjacentElement("afterend", details);
      details.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeSelectedCalendarDay();
      });
    }

    const prefix = calYear + "-" + String(calMonth + 1).padStart(2, "0");
    if (selectedCalendarDate.slice(0, 7) !== prefix) selectedCalendarDate = "";
    const events = selectedCalendarDate ? (DATA.events || []).filter((ev) => ev.date === selectedCalendarDate) : [];
    if (!events.length) selectedCalendarDate = "";

    calGrid.querySelectorAll("[data-cal-date]").forEach((btn) => {
      const selected = Boolean(selectedCalendarDate) && btn.getAttribute("data-cal-date") === selectedCalendarDate;
      btn.classList.toggle("is-selected", selected);
      if (btn.classList.contains("has-event")) btn.setAttribute("aria-expanded", selected ? "true" : "false");
    });

    details.hidden = !events.length;
    if (!events.length) {
      details.innerHTML = "";
    } else {
      const label = monthNames[calMonth] + " " + Number(selectedCalendarDate.slice(8, 10)) + ", " + calYear;
      details.innerHTML =
        '<div class="cal-selected-head"><strong>' + escapeHtml(label) + '</strong>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="calSelectedClose">Close</button></div>' +
        events.map((ev) => {
          const image = itemImage(ev);
          const venue = ev.venue || ev.location || "";
          const summary = ev.description || ev.summary || "";
          const link = ev.link || ev.url || "";
          return '<article class="cal-selected-event">' +
            (image ? '<img class="cal-selected-image" src="' + escapeHtml(image) + '" alt="' + escapeHtml(ev.title || "") + '" />' : "") +
            '<span class="cal-selected-category">' + calendarEventIcon(ev.category) + escapeHtml(ev.category || "Event") + '</span>' +
            '<h3>' + escapeHtml(ev.title || "") + '</h3>' +
            '<p class="cal-selected-meta">' + escapeHtml(ev.dateDisplay || ev.dateLabel || label) + '</p>' +
            (venue ? '<p class="cal-selected-meta"><strong>Location:</strong> ' + escapeHtml(venue) + '</p>' : "") +
            (ev.role ? '<p class="cal-selected-meta"><strong>Role:</strong> ' + escapeHtml(ev.role) + '</p>' : "") +
            (summary ? '<p class="cal-selected-summary">' + escapeHtml(summary) + '</p>' : "") +
            (link ? '<div class="item-links"><a class="btn btn-secondary btn-sm" href="' + escapeHtml(link) + '" target="_blank" rel="noopener">' + escapeHtml(ev.linkLabel || "Event Details") + ' &rarr;</a></div>' : "") +
            '</article>';
        }).join("");
      document.getElementById("calSelectedClose").addEventListener("click", closeSelectedCalendarDay);
    }

    if (!document.getElementById("calBookDifferentBtn")) {
      const book = document.createElement("button");
      book.type = "button";
      book.id = "calBookDifferentBtn";
      book.className = "cal-book-different";
      book.textContent = "Book Karine for a different date";
      book.hidden = Boolean(tabBooking && tabBooking.hidden);
      book.setAttribute("data-cal-booking", "true");
      book.addEventListener("click", () => prefillBookingDate(""));
      const note = box.querySelector(".cal-note");
      if (note) note.insertAdjacentElement("afterend", book);
      else box.appendChild(book);

    }
  }

  function renderCalendar() {
    if (!calGrid || !calMonthLabel) return;
    eventDatesSet = new Set((DATA.events || []).map((ev) => ev.date));
    calMonthLabel.textContent = monthNames[calMonth] + " " + calYear;

    const firstDow = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const dows = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

    let html = dows.map((d) => '<div class="cal-dow">' + d + "</div>").join("");
    for (let i = 0; i < firstDow; i++) {
      html += '<div class="cal-day is-empty" aria-hidden="true"></div>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso =
        calYear +
        "-" +
        String(calMonth + 1).padStart(2, "0") +
        "-" +
        String(day).padStart(2, "0");
      const hasEv = eventDatesSet.has(iso);
      const dayEvents = (DATA.events || []).filter((e) => e.date === iso);
      const dayTitle = dayEvents.map((e) => e.title).join("; ") + " — " + iso;
      html +=
        '<button type="button" class="cal-day' +
        (hasEv ? " has-event" : "") +
        (hasEv && selectedCalendarDate === iso ? " is-selected" : "") +
        '" data-cal-date="' +
        iso +
        '" aria-label="' + escapeHtml(day + " " + monthNames[calMonth] + " " + calYear + (hasEv ? ": view " + dayEvents.map(e=>e.title).join("; ") : ": request this date for speaking")) + '"' +
        (hasEv ? ' aria-controls="calSelectedDay" aria-expanded="' + (selectedCalendarDate === iso ? "true" : "false") + '"' : "") +
        ' title="' +
        (hasEv ? escapeHtml(dayTitle) : "Request " + iso) +
        '">' +
        day +
        "</button>";
    }
    calGrid.innerHTML = html;

    if (customEventsActive) {
      let agenda = document.getElementById("calMonthAgenda");
      if (!agenda) {
        agenda = document.createElement("div");
        agenda.id = "calMonthAgenda";
        agenda.className = "cal-month-agenda";
        calGrid.insertAdjacentElement("afterend", agenda);
      }
      const prefix = calYear + "-" + String(calMonth + 1).padStart(2, "0");
      const monthEvents = (DATA.events || []).filter((e) => String(e.date || "").slice(0, 7) === prefix)
        .sort((x, y) => String(x.date).localeCompare(String(y.date)));
      const months = Array.from(new Set((DATA.events || []).map((e) => String(e.date || "").slice(0, 7))
        .filter((m) => /^\d{4}-\d{2}$/.test(m)))).sort((x, y) => y.localeCompare(x));
      agenda.innerHTML =
        (monthEvents.length
          ? '<ul class="cal-month-events">' + monthEvents.map((e) =>
              "<li><span class=\"mono\">" + Number(e.date.slice(8, 10)) + " " + escapeHtml(monthNames[calMonth].slice(0, 3)) + "</span><strong>" + escapeHtml(e.title) + "</strong></li>"
            ).join("") + "</ul>"
          : '<p class="cal-note">No events listed for this month.</p>') +
        (months.length
          ? '<label class="cal-jump"><span>Jump to an event month</span><select id="calJumpSelect"><option value="">Choose a month…</option>' +
            months.map((m) => '<option value="' + escapeHtml(m) + '"' + (m === prefix ? " selected" : "") + ">" +
              escapeHtml(monthNames[Number(m.slice(5, 7)) - 1]) + " " + escapeHtml(m.slice(0, 4)) + "</option>").join("") +
            "</select></label>"
          : "");
      const jump = document.getElementById("calJumpSelect");
      if (jump) jump.addEventListener("change", () => {
        if (setCalendarDate(jump.value + "-01")) {
          calendarNavigated = true;
          renderCalendar();
        }
      });
    }

    renderSelectedCalendarDay();

    calGrid.querySelectorAll("[data-cal-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const iso = btn.getAttribute("data-cal-date");
        const events = (DATA.events || []).filter((ev) => ev.date === iso);
        if (events.length) {
          selectedCalendarDate = iso;
          calendarNavigated = true;
          renderSelectedCalendarDay();
          const details = document.getElementById("calSelectedDay");
          if (details) {
            details.focus({ preventScroll: true });
            const rect = details.getBoundingClientRect();
            if (rect.top < 80 || rect.top > window.innerHeight - 160) {
              const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              window.scrollTo({ top: window.scrollY + rect.top - 96, behavior: reduced ? "auto" : "smooth" });
            }
          }
        } else {
          prefillBookingDate(iso);
        }
      });
    });
  }

  if (calPrevBtn) {
    calPrevBtn.addEventListener("click", () => {
      calendarNavigated = true;
      calMonth--;
      if (calMonth < 0) { calMonth = 11; calYear--; }
      renderCalendar();
    });
  }
  if (calNextBtn) {
    calNextBtn.addEventListener("click", () => {
      calendarNavigated = true;
      calMonth++;
      if (calMonth > 11) { calMonth = 0; calYear++; }
      renderCalendar();
    });
  }
  renderCalendar();

  function renderEventCard(ev, isUpcoming) {
    const image = itemImage(ev);
    const imgHtml = image
      ? '<img class="card-thumb-wide" src="' + escapeHtml(image) + '" alt="' + escapeHtml(ev.title) + '" loading="lazy" />'
      : "";
    const dateText = ev.dateDisplay || ev.dateLabel || ev.date;
    const venueText = ev.venue || ev.location || "";
    const descText = ev.description || ev.summary || "";
    const linkHref = ev.link || ev.url || "";
    const linkTxt = ev.linkLabel || "Event Page";
    return (
      '<article class="expand-card">' +
      '<div class="expand-card-row">' +
      imgHtml +
      "<div>" +
      '<div class="card-kicker"><span class="mono">' +
      escapeHtml(dateText) +
      "</span><span>" +
      escapeHtml(ev.category || "") +
      "</span>" +
      (isUpcoming ? '<span class="badge-sage">Upcoming</span>' : "") +
      (customEventsActive && ev.featured ? '<span class="badge-sage">Featured</span>' : "") +
      "</div>" +
      '<h3 class="card-title">' +
      escapeHtml(ev.title) +
      "</h3>" +
      '<p class="card-intro">' +
      escapeHtml(shortSentence(descText || venueText, 120)) +
      "</p>" +
      "</div></div>" +
      '<details class="item-details">' +
      "<summary>Expand event details &amp; booking option</summary>" +
      '<div class="item-details-body">' +
      (venueText ? "<p><strong>Venue:</strong> " + escapeHtml(venueText) + "</p>" : "") +
      (ev.role ? "<p><strong>Role:</strong> " + escapeHtml(ev.role) + "</p>" : "") +
      (descText ? "<p>" + escapeHtml(descText) + "</p>" : "") +
      '<div class="item-links">' +
      (linkHref
        ? '<a class="btn btn-secondary btn-sm" href="' + escapeHtml(linkHref) + '" target="_blank" rel="noopener">' + escapeHtml(linkTxt) + " &rarr;</a>"
        : "") +
      '<button class="btn btn-ghost btn-sm" type="button" data-book-date="' +
      escapeHtml(ev.date) +
      '">Inquire About Similar Talk</button>' +
      "</div></div></details></article>"
    );
  }

  function renderEventsList() {
    if (!eventsListEl) return;
    const allEvents = (DATA.events || []).slice();
    const allUpcoming = allEvents
      .filter(eventIsUpcoming)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const upcomingEvents = allUpcoming.slice(0, 3);
    const moreUpcoming = customEventsActive ? allUpcoming.slice(3) : [];
    const upcomingIds = new Set(upcomingEvents.concat(moreUpcoming).map((e) => e.id));
    const pastEvents = allEvents
      .filter((ev) => !upcomingIds.has(ev.id))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    let html = '<div class="events-group-header"><span>Upcoming Events (Next 3)</span><span class="mono">' + upcomingEvents.length + " Announced</span></div>";

    if (upcomingEvents.length) {
      html += upcomingEvents.map((ev) => renderEventCard(ev, true)).join("");
    }

    if (upcomingEvents.length < 3) {
      html +=
        '<div class="events-upcoming-cta">' +
        "<span>Looking to host Dr. Megerdoomian for an upcoming keynote, panel, or university lecture?</span>" +
        '<button class="btn btn-secondary btn-sm" type="button" id="requestUpcomingDateBtn">Request an Upcoming Date &rarr;</button>' +
        "</div>";
    }

    if (moreUpcoming.length) {
      html += '<details class="item-details more-upcoming-events"><summary>Show More Upcoming Events (' + moreUpcoming.length + ')</summary><div class="item-details-body card-grid card-grid-1">' +
        moreUpcoming.map((ev) => renderEventCard(ev, true)).join("") + "</div></details>";
    }

    if (pastEvents.length) {
      html +=
        '<div class="past-events-toggle-row">' +
        '<button class="btn btn-secondary btn-sm" type="button" id="togglePastEventsBtn" aria-expanded="false" aria-controls="pastEventsPanel">Show Past Events (' +
        pastEvents.length +
        ")</button>" +
        "</div>" +
        '<div class="past-events-panel" id="pastEventsPanel" hidden>' +
        '<div class="events-group-header" style="margin-top:4px;"><span>Past Events &amp; Speaking Highlights</span><span class="mono">' +
        pastEvents.length +
        " Past</span></div>" +
        pastEvents.map((ev) => renderEventCard(ev, false)).join("") +
        "</div>";
    }

    eventsListEl.innerHTML = html;

    const reqUpBtn = document.getElementById("requestUpcomingDateBtn");
    if (reqUpBtn) {
      reqUpBtn.addEventListener("click", () => prefillBookingDate(""));
    }

    const togglePastBtn = document.getElementById("togglePastEventsBtn");
    const pastPanel = document.getElementById("pastEventsPanel");
    if (togglePastBtn && pastPanel) {
      togglePastBtn.addEventListener("click", () => {
        const willShow = pastPanel.hidden;
        pastPanel.hidden = !willShow;
        togglePastBtn.setAttribute("aria-expanded", willShow ? "true" : "false");
        togglePastBtn.textContent = willShow
          ? "Hide Past Events"
          : "Show Past Events (" + pastEvents.length + ")";
      });
    }

    eventsListEl.querySelectorAll("[data-book-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefillBookingDate(btn.getAttribute("data-book-date"));
      });
    });
  }
  renderEventsList();

  // ==================== 8. ESSAYS (SHORT INTRO -> EXPANDABLE SUMMARY) ====================
  const essaysListEl = document.getElementById("essaysList");
  let customEssaysActive = false;
  function renderEssaysList() {
    if (!essaysListEl) return;
    essaysListEl.innerHTML = (DATA.essays || [])
      .map((es) => {
        const image = itemImage(es);
        const imgHtml = image
          ? '<img class="card-thumb-wide" src="' + escapeHtml(image) + '" alt="' + escapeHtml(es.title) + '" loading="lazy" />'
          : "";
        return (
          '<article class="expand-card">' +
          '<div class="expand-card-row">' +
          imgHtml +
          "<div>" +
          '<div class="card-kicker"><span class="mono">' +
          escapeHtml(es.date) +
          "</span><span>" +
          escapeHtml(es.category) +
          "</span></div>" +
          '<h3 class="card-title">' +
          escapeHtml(es.title) +
          "</h3>" +
          '<p class="card-intro">' +
          escapeHtml(shortSentence(es.excerpt, 115)) +
          "</p>" +
          "</div></div>" +
          '<details class="item-details">' +
          "<summary>Expand summary &amp; read essay</summary>" +
          '<div class="item-details-body">' +
          "<p>" +
          escapeHtml(es.excerpt) +
          "</p>" +
          '<div class="item-links">' +
          '<a class="btn btn-primary btn-sm" href="' +
          escapeHtml(es.url) +
          '" target="_blank" rel="noopener">Read Full Essay (' +
          escapeHtml(es.readTime || "Read") +
          ") &rarr;</a>" +
          "</div></div></details></article>"
        );
      })
      .join("");
  }
  renderEssaysList();

  // ==================== 9. SITE-WIDE EXPANDING SEARCH (HEADER DRAWER) ====================
  const searchToggleBtn = document.getElementById("searchToggleBtn");
  const searchDrawer = document.getElementById("searchDrawer");
  const globalSearchInput = document.getElementById("globalSearchInput");
  const searchClearBtn = document.getElementById("searchClearBtn");
  const globalSearchStatus = document.getElementById("globalSearchStatus");

  function toggleSearch(forceState) {
    if (!searchDrawer || !searchToggleBtn) return;
    const open = typeof forceState === "boolean" ? forceState : !searchDrawer.classList.contains("is-open");
    searchDrawer.classList.toggle("is-open", open);
    searchToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && globalSearchInput) globalSearchInput.focus();
  }

  if (searchToggleBtn) {
    searchToggleBtn.addEventListener("click", () => toggleSearch());
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "")) {
      e.preventDefault();
      toggleSearch(true);
    } else if (e.key === "Escape" && searchDrawer && searchDrawer.classList.contains("is-open")) {
      toggleSearch(false);
    }
  });

  function runGlobalSearch() {
    const q = (globalSearchInput ? globalSearchInput.value : "").trim().toLowerCase();
    if (pubSearchInput) {
      pubSearchInput.value = q;
      renderPublications();
    }
    if (!q) {
      if (globalSearchStatus) globalSearchStatus.textContent = "Press Enter or type to filter and auto-open matching sections.";
      return;
    }
    let matchedSections = 0;
    sections.forEach((sec) => {
      const hit = sec.textContent.toLowerCase().includes(q);
      setSectionOpen(sec, hit);
      if (hit) matchedSections++;
    });
    if (globalSearchStatus) {
      globalSearchStatus.textContent = matchedSections
        ? "Opened " + matchedSections + " matching section" + (matchedSections === 1 ? "" : "s") + ' for "' + q + '".'
        : 'No sections matched "' + q + '".';
    }
  }

  if (globalSearchInput) {
    globalSearchInput.addEventListener("input", runGlobalSearch);
    globalSearchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const firstOpen = sections.find((s) => s.classList.contains("is-open"));
        if (firstOpen) firstOpen.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  if (searchClearBtn && globalSearchInput) {
    searchClearBtn.addEventListener("click", () => {
      globalSearchInput.value = "";
      runGlobalSearch();
      sections.forEach((s) => setSectionOpen(s, false));
    });
  }

  // ==================== 10. LIVE CONTACT FORM (/api/contact) ====================
  const contactForm = document.getElementById("contactForm");
  const ctSubmitBtn = document.getElementById("ctSubmitBtn");
  const ctStatus = document.getElementById("ctStatus");

  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (ctStatus) {
        ctStatus.className = "form-status";
        ctStatus.textContent = "";
      }
      const fd = new FormData(contactForm);
      const payload = {
        website: String(fd.get("website") || ""),
        name: String(fd.get("name") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        affiliation: String(fd.get("affiliation") || "").trim(),
        inquiryType: String(fd.get("inquiryType") || "").trim(),
        message: String(fd.get("message") || "").trim(),
        consent: Boolean(document.getElementById("ctConsent") && document.getElementById("ctConsent").checked)
      };

      if (payload.name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) || !payload.inquiryType || payload.message.length < 5 || !payload.consent) {
        if (ctStatus) {
          ctStatus.className = "form-status is-err";
          ctStatus.textContent = "Please complete your name, valid email, inquiry type, brief message, and confirmation checkbox.";
        }
        return;
      }

      if (ctSubmitBtn) {
        ctSubmitBtn.disabled = true;
        ctSubmitBtn.textContent = "Sending…";
      }

      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Unable to send message.");
        }
        if (ctStatus) {
          ctStatus.className = "form-status is-ok";
          ctStatus.textContent = "Message received (Ref: " + json.referenceId + "). Thank you—your message for Dr. Karine Megerdoomian has been logged.";
        }
        contactForm.reset();
      } catch (err) {
        if (ctStatus) {
          ctStatus.className = "form-status is-err";
          ctStatus.textContent = err.message || "Unable to send message right now. Please try again.";
        }
      } finally {
        if (ctSubmitBtn) {
          ctSubmitBtn.disabled = false;
          ctSubmitBtn.innerHTML = "Send Message to Dr. Megerdoomian &rarr;";
        }
      }
    });
  }

  // ==================== 11. LIVE BOOKING REQUEST FORM (/api/booking-request) ====================
  const bookingForm = document.getElementById("bookingForm");
  const bkSubmitBtn = document.getElementById("bkSubmitBtn");
  const bkStatus = document.getElementById("bkStatus");

  if (bookingForm) {
    bookingForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (bkStatus) {
        bkStatus.className = "form-status";
        bkStatus.textContent = "";
      }
      const fd = new FormData(bookingForm);
      const payload = {
        website: String(fd.get("website") || ""),
        name: String(fd.get("name") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        organization: String(fd.get("organization") || "").trim(),
        engagementType: String(fd.get("engagementType") || "").trim(),
        targetDate: String(fd.get("targetDate") || "").trim(),
        format: String(fd.get("format") || "").trim(),
        budget: String(fd.get("budget") || "").trim(),
        notes: String(fd.get("notes") || "").trim(),
        consent: Boolean(document.getElementById("bkConsent") && document.getElementById("bkConsent").checked)
      };

      if (payload.name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) || !payload.engagementType || !payload.consent) {
        if (bkStatus) {
          bkStatus.className = "form-status is-err";
          bkStatus.textContent = "Please complete your name, valid email, engagement type, and confirmation checkbox.";
        }
        return;
      }

      if (bkSubmitBtn) {
        bkSubmitBtn.disabled = true;
        bkSubmitBtn.textContent = "Submitting…";
      }

      try {
        const res = await fetch("/api/booking-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || "Unable to submit request.");
        }
        if (bkStatus) {
          bkStatus.className = "form-status is-ok";
          bkStatus.textContent = "Request received (Ref: " + json.referenceId + "). Thank you—your inquiry has been logged.";
        }
        bookingForm.reset();
      } catch (err) {
        if (bkStatus) {
          bkStatus.className = "form-status is-err";
          bkStatus.textContent = err.message || "Unable to submit request right now. Please try again.";
        }
      } finally {
        if (bkSubmitBtn) {
          bkSubmitBtn.disabled = false;
          bkSubmitBtn.innerHTML = "Submit Booking Request &rarr;";
        }
      }
    });
  }

  const fy = document.getElementById("footerYear");
  if (fy) fy.textContent = String(new Date().getFullYear());

  // ==================== 12. LIVE HYDRATION FROM /api/site-content ====================
  function renderPlacedWorks() {
    document.querySelectorAll(".custom-placed-work").forEach((el) => el.remove());
    const originalBooks = new Map();
    document.querySelectorAll("#panel-books .expand-card").forEach((card) => {
      const h = card.querySelector(".card-title");
      if (h) originalBooks.set(h.getAttribute("data-original-title") || h.textContent.trim(), card);
    });

    (DATA.publications || []).forEach((p) => {
      const type = String(p.type || "");
      let target = "";
      if (/book/i.test(type)) target = "books";
      else if (/zoorna institute|non.?profit|advocacy/i.test(type)) target = "nonprofit";
      else if (/advisory/i.test(type)) target = "business";
      if (!target) return;

      // Update a matching static book card only for newly tracked edits.
      const knownIds = {
        "pub-predicate-book-2026": "book-predicate-composition",
        "pub-persian-pedagogy-2025": "book-persian-pedagogy"
      };
      if (knownIds[p.id] && p.imageUrl !== undefined) {
        const card = document.getElementById(knownIds[p.id]);
        if (card) {
          const title = card.querySelector(".card-title");
          const image = card.querySelector("img");
          if (title) title.textContent = p.title || "";
          if (image) {
            image.hidden = !p.imageUrl;
            if (p.imageUrl) {
              image.src = p.imageUrl;
              image.alt = p.title || "";
            }
          }
        }
        return;
      }

      if (!/^pub-\d{13}$/.test(String(p.id || ""))) return;
      const panel = document.getElementById("panel-" + target);
      const grid = panel && panel.querySelector(".card-grid");
      if (!grid) return;
      const card = document.createElement("article");
      card.className = "expand-card custom-placed-work";
      const image = itemImage(p);
      card.innerHTML =
        '<div class="expand-card-row">' +
        (image ? '<img class="work-cover" src="' + escapeHtml(image) + '" alt="' + escapeHtml(p.title || "") + '" loading="lazy" />' : "") +
        '<div class="work-card-content"><div class="card-kicker"><span class="mono">' + escapeHtml(p.year || "") +
        "</span><span>" + escapeHtml(type) + "</span>" +
        (p.featured ? '<span class="badge-sage">Featured</span>' : "") + "</div>" +
        '<h3 class="card-title">' + escapeHtml(p.title || "") + "</h3>" +
        '<p class="card-intro">' + escapeHtml(shortSentence(p.abstract || "", 135)) + "</p></div></div>" +
        '<details class="item-details"><summary>Expand details</summary><div class="item-details-body">' +
        (p.venue ? "<p><strong>Venue:</strong> " + escapeHtml(p.venue) + "</p>" : "") +
        "<p>" + escapeHtml(p.abstract || "") + "</p>" +
        (p.weblink ? '<div class="item-links"><a class="btn btn-secondary btn-sm" href="' + escapeHtml(p.weblink) +
          '" target="_blank" rel="noopener">' + escapeHtml(p.weblinkLabel || "View Work") + " &rarr;</a></div>" : "") +
        "</div></details>";
      grid.prepend(card);
    });
  }

  let lastResearchExpandedDefault = false;
  function applySiteContent(content) {
    if (!content || typeof content !== "object") return;

    // 1. Events
    if (Array.isArray(content.events)) {
      customEventsActive = true;
      DATA.events = content.events.filter(Boolean).map(reconcileLegacyEvent).map((e) =>
        Object.assign({}, e, { date: e.date || parseEventDisplayDate(e.dateDisplay || e.displayDate) || "", venue: e.venue || e.location || "", description: e.description || e.summary || "" })
      );
      focusCalendarOnEvents();
      renderCalendar();
      renderEventsList();
      const evBadge = document.querySelector("#events .acc-count");
      if (evBadge) evBadge.textContent = DATA.events.length + (DATA.events.length === 1 ? " Event" : " Events");
    }

    // 2. Works / Publications
    if (Array.isArray(content.works)) {
      customWorksActive = true;
      DATA.publications = content.works.filter(Boolean);
      const filterWrap = document.getElementById("pubFilterPills");
      if (filterWrap) {
        const types = Array.from(new Set(DATA.publications.map((p) => p.type).filter(Boolean)));
        filterWrap.querySelectorAll("[data-custom-filter]").forEach((b) => {
          const at = pubFilterPills.indexOf(b);
          if (at >= 0) pubFilterPills.splice(at, 1);
          b.remove();
        });
        types.forEach((type) => {
          if (pubFilterPills.some((b) => b.getAttribute("data-pub-type") === type) || /book/i.test(type)) return;
          const b = document.createElement("button");
          b.type = "button";
          b.className = "filter-pill" + (activePubType === type ? " is-active" : "");
          b.setAttribute("data-pub-type", type);
          b.setAttribute("data-custom-filter", "true");
          b.textContent = type;
          b.addEventListener("click", () => {
            activePubType = type;
            pubFilterPills.forEach((pill) => pill.classList.toggle("is-active", pill === b));
            renderPublications();
          });
          filterWrap.appendChild(b);
          pubFilterPills.push(b);
        });

        const topics = Array.from(new Set(DATA.publications.reduce((all, p) => all.concat(p.topics || []), []))).sort();
        let topicSelect = document.getElementById("pubTopicFilter");
        if (!topicSelect) {
          topicSelect = document.createElement("select");
          topicSelect.id = "pubTopicFilter";
          topicSelect.className = "pub-topic-filter";
          topicSelect.setAttribute("aria-label", "Filter publications by topic");
          filterWrap.insertAdjacentElement("afterend", topicSelect);
          topicSelect.addEventListener("change", () => {
            activePubTopic = topicSelect.value || "ALL";
            renderPublications();
          });
        }
        if (!topics.includes(activePubTopic)) activePubTopic = "ALL";
        topicSelect.innerHTML = '<option value="ALL">All Topics</option>' + topics.map((t) =>
          '<option value="' + escapeHtml(t) + '">' + escapeHtml(t) + "</option>").join("");
        topicSelect.value = activePubTopic;
        topicSelect.hidden = topics.length === 0;
      }
      if (pubSearchInput) pubSearchInput.placeholder = "Search " + DATA.publications.length + " works by title, topic, year, or venue…";
      renderPublications();
      renderPlacedWorks();
    }

    // 3. Essays
    if (Array.isArray(content.essays)) {
      customEssaysActive = true;
      DATA.essays = content.essays.filter(Boolean);
      renderEssaysList();
      const esBadge = document.querySelector("#essays .acc-count");
      if (esBadge) esBadge.textContent = DATA.essays.length + (DATA.essays.length === 1 ? " Essay" : " Essays");
    }

    // Rebuild unified catalog whenever any collection changes
    if (Array.isArray(content.events) || Array.isArray(content.works) || Array.isArray(content.essays)) {
      unifiedCatalog = buildUnifiedCatalog();
      renderUnifiedResults();
    }

    // 4. Settings (Hero, Sliding Phrases, Announcement Banner, Video, Contact & Social Links)
    const s = content.settings;
    if (s && typeof s === "object") {
      if (s.displayName) {
        const pmStrong = document.querySelector(".portrait-meta strong");
        if (pmStrong) pmStrong.textContent = s.displayName;
        if (s.displayName !== "Dr. Karine Megerdoomian") {
          const brand = document.querySelector(".brand-name");
          if (brand) brand.textContent = s.displayName;
        } else {
          const brand = document.querySelector(".brand-name");
          if (brand) brand.textContent = "Karine Megerdoomian";
        }
      }
      if (s.portraitCaptionSub) {
        const pmSpan = document.querySelector(".portrait-meta span");
        if (pmSpan) pmSpan.textContent = s.portraitCaptionSub;
      }
      if (Array.isArray(s.eyebrow) && s.eyebrow.length) {
        const eb = document.querySelector(".hero .hero-eyebrow");
        if (eb) {
          eb.innerHTML = s.eyebrow
            .map((t) => "<span>" + escapeHtml(t) + "</span>")
            .join('<span class="dot" aria-hidden="true"></span>');
        }
      }
      if (s.heroTitle) {
        const h1 = document.querySelector(".hero h1");
        if (h1) {
          const accent = s.heroTitleAccent || "";
          if (accent && s.heroTitle.includes(accent)) {
            const idx = s.heroTitle.indexOf(accent);
            h1.innerHTML =
              escapeHtml(s.heroTitle.slice(0, idx)) +
              '<span class="accent-word">' + escapeHtml(accent) + "</span>" +
              escapeHtml(s.heroTitle.slice(idx + accent.length));
          } else {
            h1.textContent = s.heroTitle;
          }
        }
      }
      if (s.heroOpening) {
        const op = document.querySelector(".hero-opening-words");
        if (op) op.textContent = s.heroOpening;
      }
      if (s.heroSubLead || s.heroSubBody) {
        const sub = document.querySelector(".hero-sub-words");
        if (sub) {
          sub.innerHTML =
            (s.heroSubLead ? "<strong>" + escapeHtml(s.heroSubLead) + "</strong> " : "") +
            escapeHtml(s.heroSubBody || "");
        }
      }
      if (Array.isArray(s.phrases)) {
        const wrap = document.querySelector(".verbatim-phrases");
        if (wrap) {
          wrap.innerHTML = s.phrases
            .map((p, i) => '<span class="phrase-pill">' + escapeHtml(p) + "</span>")
            .join("");
        }
      }
      if (s.announcement) {
        const banner = document.getElementById("announcementBanner");
        const flagOn = content.flags && content.flags.announcementBanner !== undefined
          ? Boolean(content.flags.announcementBanner)
          : Boolean(s.announcement.enabled);
        if (banner) {
          if (flagOn && s.announcement.text) {
            banner.innerHTML =
              '<div class="announcement-banner-inner"><span>' +
              escapeHtml(s.announcement.text) +
              "</span>" +
              (s.announcement.linkLabel && s.announcement.linkUrl
                ? '<a href="' + escapeHtml(s.announcement.linkUrl) + '" target="_blank" rel="noopener">' + escapeHtml(s.announcement.linkLabel) + "</a>"
                : "") +
              "</div>";
            banner.hidden = false;
          } else {
            banner.hidden = true;
          }
        }
      }
      if (s.video) {
        const vidCard = document.getElementById("overview-video");
        const vidEl = document.getElementById("splashVideo");
        const playLbl = document.querySelector("#videoPlayOverlay .play-label");
        if (playLbl && s.video.title) playLbl.textContent = "▶ " + s.video.title;
        if (vidEl && s.video.poster) vidEl.setAttribute("poster", s.video.poster);
        if (vidEl && s.video.url) {
          const srcEl = vidEl.querySelector("source");
          if (srcEl && srcEl.getAttribute("src") !== s.video.url) {
            srcEl.setAttribute("src", s.video.url);
            vidEl.load();
          }
        }
        if (vidCard) {
          vidCard.hidden = s.video.visible === false;
          let caption = vidCard.querySelector(".video-custom-caption");
          const hasCaption = s.video.caption && s.video.caption !== "Natural-Pace Overview Video (1:02)";
          if (hasCaption) {
            if (!caption) {
              caption = document.createElement("p");
              caption.className = "video-custom-caption";
              vidCard.appendChild(caption);
            }
            caption.textContent = s.video.caption;
          } else if (caption) caption.remove();
        }
        const overlayBtn = document.getElementById("videoPlayOverlay");
        if (overlayBtn && s.video.title) overlayBtn.setAttribute("aria-label", s.video.title);
        if (vidEl && s.video.url) {
          const chapters = vidCard && vidCard.querySelector(".video-chapters-inline");
          if (chapters) chapters.hidden = s.video.url !== "assets/video/karine-splash.mp4";
        }
      }
      if (s.contact) {
        const ctSec = document.getElementById("contact-section");
        if (ctSec) {
          const eb = ctSec.querySelector(".hero-eyebrow");
          if (eb && s.contact.availabilityStatus) eb.textContent = s.contact.availabilityStatus;
          const introP = ctSec.querySelector(".booking-grid > div > p");
          if (introP && (s.contact.availabilityNote !== undefined || s.contact.email !== undefined)) {
            introP.innerHTML =
              escapeHtml(s.contact.availabilityNote) +
              (s.contact.email
                ? ' <br /><a href="mailto:' + escapeHtml(s.contact.email) + '" style="font-weight:600;color:var(--accent);">' + escapeHtml(s.contact.email) + "</a>"
                : "");
          }
          if (Array.isArray(s.contact.keynoteTopics)) {
            const ul = ctSec.querySelector(".expand-card ul");
            if (ul) ul.innerHTML = s.contact.keynoteTopics.map((t) => "<li>" + escapeHtml(t) + "</li>").join("");
          }
          if (Array.isArray(s.contact.links)) {
            const strip = ctSec.querySelector(".direct-links-strip");
            if (strip) {
              strip.innerHTML = s.contact.links
                .map((l) => '<a class="btn btn-ghost btn-sm" href="' + escapeHtml(l.url) + '" target="_blank" rel="noopener">' + escapeHtml(l.label) + "</a>")
                .join("");
            }
            const profileLinks = Array.from(document.querySelectorAll("#panel-about .item-links"))[0];
            if (profileLinks) {
              const originalLinks = [
                ["Google Scholar", "https://scholar.google.com/citations?user=GqR4T1oAAAAJ"],
                ["ResearchGate", "https://www.researchgate.net/profile/Karine-Megerdoomian"],
                ["Academia.edu", "https://independent.academia.edu/KarineMegerdoomian"],
                ["LinkedIn", "https://www.linkedin.com/in/karine-megerdoomian-5801267/"],
                ["Substack", "https://substack.com/@karinemegerdoomian"],
                ["Zoorna AI", "https://www.zoorna.ai/"],
                ["Zoorna Institute", "https://www.linkedin.com/company/zoornainstitute"],
                ["karinemegerdoomian.org", "https://www.karinemegerdoomian.org/"]
              ];
              const same = s.contact.links.length === originalLinks.length && s.contact.links.every((l, i) => l.label === originalLinks[i][0] && l.url === originalLinks[i][1]);
              if (!same || profileLinks.getAttribute("data-customized")) {
                profileLinks.innerHTML = s.contact.links.map((l) => '<a class="btn btn-secondary btn-sm" href="' + escapeHtml(l.url) + '" target="_blank" rel="noopener">' + escapeHtml(l.label) + "</a>").join("");
                profileLinks.setAttribute("data-customized", same ? "" : "true");
              }
            }
          }
        }
      }
    }

    if (!s && content.flags && content.flags.announcementBanner === false) {
      const banner = document.getElementById("announcementBanner");
      if (banner) banner.hidden = true;
    }

    // 5. All 7 Collapsible Sections
    if (Array.isArray(content.sections)) {
      for (const sec of content.sections) {
        const secEl = document.getElementById(sec.id);
        if (!secEl) continue;
        const t = secEl.querySelector(".acc-title");
        const sub = secEl.querySelector(".acc-subtitle");
        const badge = secEl.querySelector(".acc-count");
        if (t && sec.title) t.textContent = sec.title;
        if (sub && sec.subtitle) sub.textContent = sec.subtitle;
        if (badge && sec.id !== "research") {
          if (sec.id === "events" && Array.isArray(content.events) && (sec.badge === "9 Events" || /^\d+ Events?$/.test(sec.badge || ""))) {
            badge.textContent = DATA.events.length + (DATA.events.length === 1 ? " Event" : " Events");
          } else if (sec.id === "essays" && Array.isArray(content.essays) && (sec.badge === "5 Essays" || /^\d+ Essays?$/.test(sec.badge || ""))) {
            badge.textContent = DATA.essays.length + (DATA.essays.length === 1 ? " Essay" : " Essays");
          } else if (sec.badge !== undefined) {
            badge.textContent = sec.badge;
          }
        }

        const panel = document.getElementById("panel-" + sec.id);
        if (panel) {
          const oldNote = panel.querySelector(".custom-section-note");
          if (oldNote) oldNote.remove();
          const hasNote = sec.expandedNote && String(sec.expandedNote).trim() !== "";
          const hasLinks = Array.isArray(sec.links) && sec.links.length > 0;
          if (hasNote || hasLinks) {
            const noteDiv = document.createElement("div");
            noteDiv.className = "custom-section-note";
            noteDiv.innerHTML =
              (hasNote ? "<p>" + escapeHtml(sec.expandedNote) + "</p>" : "") +
              (hasLinks
                ? '<div class="item-links">' +
                    sec.links.map((l) => '<a class="btn btn-secondary btn-sm" href="' + escapeHtml(l.url) + '" target="_blank" rel="noopener">' + escapeHtml(l.label) + " &rarr;</a>").join("") +
                  "</div>"
                : "");
            panel.insertBefore(noteDiv, panel.firstChild);
          }
        }
      }
    }

    // 6. Media Overrides (Hero Portrait)
    if (content.mediaOverrides) {
      const portraitImg = document.querySelector(".portrait-frame img");
      if (portraitImg) portraitImg.setAttribute("src", content.mediaOverrides.heroPortrait || "assets/images/karine-portrait-hero.webp");
    }

    // 7. Feature Flags
    const f = content.flags;
    if (f && typeof f === "object") {
      const ov = document.getElementById("overview-video");
      if (ov && f.overviewVideo !== undefined) ov.hidden = !f.overviewVideo;

      const uf = document.getElementById("unified-finder");
      if (uf && f.unifiedSearch !== undefined) uf.hidden = !f.unifiedSearch;

      const calCard = document.querySelector("#events .calendar-box, #events .calendar-card");
      if (calCard && f.eventsCalendar !== undefined) calCard.hidden = !f.eventsCalendar;

      const pubEl = document.getElementById("publicationsList");
      if (pubEl && f.researchArchive !== undefined) {
        pubEl.hidden = !f.researchArchive;
        const research = document.getElementById("panel-research");
        if (research) {
          research.querySelectorAll(".filter-toolbar, #pubTopicFilter").forEach((el) => {
            el.hidden = !f.researchArchive;
          });
        }
      }

      if (f.researchExpandedByDefault !== undefined) {
        const expanded = f.researchExpandedByDefault === true;
        if (expanded !== lastResearchExpandedDefault) {
          pubShowAll = expanded;
          lastResearchExpandedDefault = expanded;
          renderPublications();
        }
      }

      const tc = document.getElementById("tabContact");
      const pc = document.getElementById("paneContact");
      const tb = document.getElementById("tabBooking");
      const pb = document.getElementById("paneBooking");
      const ctSection = document.getElementById("contact-section");
      if (ctSection) ctSection.hidden = f.contactForm === false && f.bookingForm === false;
      if (tc) tc.hidden = f.contactForm === false;
      if (tb) tb.hidden = f.bookingForm === false;
      document.querySelectorAll('[data-inquiry-tab="contact"]').forEach((el) => { el.hidden = f.contactForm === false; });
      document.querySelectorAll('[data-inquiry-tab="booking"], [data-cal-booking]').forEach((el) => { el.hidden = f.bookingForm === false; });
      if (f.contactForm === false && f.bookingForm !== false) switchInquiryTab("booking");
      else if (f.bookingForm === false && f.contactForm !== false) switchInquiryTab("contact");
      else if (tb && tb.classList.contains("is-active")) switchInquiryTab("booking");
      else if (tc) switchInquiryTab("contact");

      if (f.sections && typeof f.sections === "object") {
        for (const [secId, visible] of Object.entries(f.sections)) {
          const secEl = document.getElementById(secId);
          if (secEl) secEl.hidden = visible === false;
          document.querySelectorAll('[data-open-acc="' + secId + '"]').forEach((navLink) => {
            navLink.hidden = visible === false;
          });
        }
      }
    }
  }

  let liveContentSignature = null;
  let liveContentRequest = 0;
  let liveContentLoaded = false;

  function hydrateLiveData(data) {
    if (!data || !data.ok) return Promise.resolve();
    const content = data.content || {};
    const signature = JSON.stringify(content);
    if (liveContentLoaded && signature === liveContentSignature) return Promise.resolve();
    const previous = liveContentSignature ? JSON.parse(liveContentSignature) : {};
    const removed = liveContentLoaded && Object.keys(previous).some((key) => !(key in content));
    liveContentLoaded = true;
    liveContentSignature = signature;

    if (removed) {
      // A reset or restore removed overrides; apply the original values for those areas.
      return fetch("/assets/site-baseline.json", { cache: "no-store" })
        .then((r) => r.ok ? r.json() : null)
        .then((base) => {
          if (signature !== liveContentSignature) return;
          if (base) {
            const restored = Object.assign({}, content);
            Object.keys(previous).forEach((key) => {
              if (!(key in restored) && base[key] !== undefined) restored[key] = base[key];
            });
            applySiteContent(restored);
          } else {
            window.location.reload();
          }
        });
    }
    if (data.hasOverrides && data.content) applySiteContent(data.content);
    return Promise.resolve();
  }

  function refreshLiveContent() {
    const requestId = ++liveContentRequest;
    return fetch("/api/site-content", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (requestId === liveContentRequest) return hydrateLiveData(data);
      })
      .catch(() => {
        // Keep the currently rendered site if the network is unavailable.
      });
  }

  refreshLiveContent();
  let liveRefreshTimer = null;
  function scheduleLiveRefresh() {
    clearTimeout(liveRefreshTimer);
    liveRefreshTimer = setTimeout(refreshLiveContent, 100);
  }
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) scheduleLiveRefresh();
  });
  window.addEventListener("focus", scheduleLiveRefresh);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") scheduleLiveRefresh();
  });
  window.addEventListener("storage", (e) => {
    if (e.key === "km_site_content_changed") scheduleLiveRefresh();
  });
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("km-site-content");
      channel.addEventListener("message", scheduleLiveRefresh);
    }
  } catch (_) {}
})();
