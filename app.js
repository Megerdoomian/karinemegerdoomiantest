// Dr. Karine Megerdoomian Showcase — Clean Collapsible Navigation, Unmuted Video, Calendar & Live Booking
(function () {
  "use strict";

  const DATA = window.KM_DATA || { publications: [], events: [], essays: [] };

  const escapeHtml = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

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

  // Auto-open section when clicking nav links or Explore Her Work
  document.querySelectorAll("[data-open-acc]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const targetId = link.getAttribute("data-open-acc");
      if (targetId) {
        e.preventDefault();
        openSectionById(targetId, true);
        if (mobileDrawer) {
          mobileDrawer.classList.remove("is-open");
          if (mobileMenuBtn) mobileMenuBtn.setAttribute("aria-expanded", "false");
        }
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

  // Mobile Menu Drawer
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileDrawer = document.getElementById("mobileDrawer");
  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener("click", () => {
      const open = mobileDrawer.classList.toggle("is-open");
      mobileMenuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // ==================== 3. SPLASH VIDEO (UNMUTED BY DEFAULT) ====================
  const video = document.getElementById("splashVideo");
  const overlay = document.getElementById("videoPlayOverlay");
  const timecode = document.getElementById("vidTimecode");
  const chapPills = Array.from(document.querySelectorAll(".chap-pill"));

  const fmtTime = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return "00:" + String(s).padStart(2, "0");
  };

  if (video) {
    // Explicitly ensure unmuted by default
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

    video.addEventListener("timeupdate", () => {
      const t = video.currentTime || 0;
      if (timecode) {
        const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : 30;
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

  // ==================== 4. PUBLICATIONS ARCHIVE (SHORT INTRO -> EXPANDABLE ABSTRACT) ====================
  const pubListEl = document.getElementById("publicationsList");
  const pubSearchInput = document.getElementById("pubSearchInput");
  const pubFilterPills = Array.from(document.querySelectorAll("[data-pub-type]"));
  const pubCountPill = document.getElementById("pubCountPill");
  let activePubType = "ALL";

  function shortSentence(text, maxLen) {
    const clean = String(text || "").trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut) + "…";
  }

  function renderPublications() {
    if (!pubListEl) return;
    const q = (pubSearchInput ? pubSearchInput.value : "").trim().toLowerCase();
    const filtered = (DATA.publications || []).filter((p) => {
      if (activePubType !== "ALL") {
        if (activePubType === "Book" && !/book/i.test(p.type)) return false;
        if (activePubType !== "Book" && p.type !== activePubType) return false;
      }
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
      pubListEl.innerHTML = '<div class="expand-card"><p class="card-intro">No publications match your current filter. Try clearing the search box.</p></div>';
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
        return (
          '<article class="expand-card">' +
          '<div class="card-kicker"><span class="mono">' +
          escapeHtml(p.dateLabel || p.year) +
          "</span><span>" +
          escapeHtml(p.type) +
          "</span></div>" +
          '<h3 class="card-title">' +
          escapeHtml(p.title) +
          "</h3>" +
          '<p class="card-intro">' +
          escapeHtml(intro) +
          "</p>" +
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
          "</div>" +
          "</details>" +
          "</article>"
        );
      })
      .join("");
  }

  pubFilterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      activePubType = pill.getAttribute("data-pub-type") || "ALL";
      pubFilterPills.forEach((b) => b.classList.toggle("is-active", b === pill));
      renderPublications();
    });
  });

  if (pubSearchInput) {
    pubSearchInput.addEventListener("input", renderPublications);
  }
  renderPublications();

  // ==================== 5. SPEAKING & EVENTS CALENDAR ====================
  const calGrid = document.getElementById("calGrid");
  const calMonthLabel = document.getElementById("calMonthLabel");
  const calPrevBtn = document.getElementById("calPrevBtn");
  const calNextBtn = document.getElementById("calNextBtn");
  const eventsListEl = document.getElementById("eventsList");
  const bkDateInput = document.getElementById("bkDate");

  // Anchor on March 2027 (SilkRoadNLP 2027 · EACL Athens, March 14, 2027)
  let calYear = 2027;
  let calMonth = 2; // 0-indexed (2 = March)

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const eventDatesSet = new Set((DATA.events || []).map((ev) => ev.date));

  function prefillBookingDate(isoDate) {
    if (bkDateInput) bkDateInput.value = isoDate;
    const bookingEl = document.getElementById("booking");
    if (bookingEl) bookingEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderCalendar() {
    if (!calGrid || !calMonthLabel) return;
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
      html +=
        '<button type="button" class="cal-day' +
        (hasEv ? " has-event" : "") +
        '" data-cal-date="' +
        iso +
        '" title="' +
        (hasEv ? "Verified event on " + iso + " — click to inquire" : "Request " + iso) +
        '">' +
        day +
        "</button>";
    }
    calGrid.innerHTML = html;

    calGrid.querySelectorAll("[data-cal-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefillBookingDate(btn.getAttribute("data-cal-date"));
      });
    });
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
  renderCalendar();

  if (eventsListEl) {
    eventsListEl.innerHTML = (DATA.events || [])
      .map((ev) => {
        const isUpcoming = ev.status === "Upcoming" || ev.date >= "2027-01-01";
        const imgHtml = ev.image
          ? '<img class="card-thumb-wide" src="' + escapeHtml(ev.image) + '" alt="' + escapeHtml(ev.title) + '" loading="lazy" />'
          : "";
        return (
          '<article class="expand-card">' +
          '<div class="expand-card-row">' +
          imgHtml +
          "<div>" +
          '<div class="card-kicker"><span class="mono">' +
          escapeHtml(ev.dateLabel || ev.date) +
          "</span><span>" +
          escapeHtml(ev.category || "") +
          "</span>" +
          (isUpcoming ? '<span class="badge-sage">Upcoming</span>' : "") +
          "</div>" +
          '<h3 class="card-title">' +
          escapeHtml(ev.title) +
          "</h3>" +
          '<p class="card-intro">' +
          escapeHtml(shortSentence(ev.summary || ev.description || ev.location, 120)) +
          "</p>" +
          "</div></div>" +
          '<details class="item-details">' +
          "<summary>Expand event details &amp; booking option</summary>" +
          '<div class="item-details-body">' +
          (ev.location ? "<p><strong>Location / Venue:</strong> " + escapeHtml(ev.location) + "</p>" : "") +
          "<p>" +
          escapeHtml(ev.summary || ev.description || "") +
          "</p>" +
          '<div class="item-links">' +
          (ev.url
            ? '<a class="btn btn-secondary btn-sm" href="' + escapeHtml(ev.url) + '" target="_blank" rel="noopener">Event Page &rarr;</a>'
            : "") +
          '<button class="btn btn-ghost btn-sm" type="button" data-book-date="' +
          escapeHtml(ev.date) +
          '">Inquire About Similar Talk</button>' +
          "</div></div></details></article>"
        );
      })
      .join("");

    eventsListEl.querySelectorAll("[data-book-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        prefillBookingDate(btn.getAttribute("data-book-date"));
      });
    });
  }

  // ==================== 6. ESSAYS (SHORT INTRO -> EXPANDABLE SUMMARY) ====================
  const essaysListEl = document.getElementById("essaysList");
  if (essaysListEl) {
    essaysListEl.innerHTML = (DATA.essays || [])
      .map((es) => {
        const imgHtml = es.image
          ? '<img class="card-thumb-wide" src="' + escapeHtml(es.image) + '" alt="' + escapeHtml(es.title) + '" loading="lazy" />'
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

  // ==================== 7. SITE-WIDE EXPANDING SEARCH (AUTO-OPENS MATCHING SECTIONS) ====================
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
    let firstMatch = null;
    sections.forEach((sec) => {
      const hit = sec.textContent.toLowerCase().includes(q);
      setSectionOpen(sec, hit);
      if (hit) {
        matchedSections++;
        if (!firstMatch) firstMatch = sec;
      }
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

  // ==================== 8. LIVE BOOKING REQUEST FORM (/api/booking-request) ====================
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
})();
