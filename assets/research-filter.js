(function () {
  "use strict";
  try {
    if (localStorage.getItem("km_theme_v2") === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    }
  } catch (e) {}

  var themeBtn = document.getElementById("themeToggleBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", "dark");
      try { localStorage.setItem("km_theme_v2", isDark ? "light" : "dark"); } catch (e) {}
    });
  }

  var menuBtn = document.getElementById("mobileMenuBtn");
  var drawer = document.getElementById("mobileDrawer");
  if (menuBtn && drawer) {
    menuBtn.addEventListener("click", function () {
      var open = drawer.classList.toggle("is-open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    drawer.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        drawer.classList.remove("is-open");
        menuBtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  var fy = document.getElementById("footerYear");
  if (fy) fy.textContent = String(new Date().getFullYear());

  // Tap Pill Glide + Search Expand filter across research pillars & applications
  var pillWrap = document.getElementById("researchGlidePills");
  var indicator = document.getElementById("researchGlideIndicator");
  var searchWrap = document.getElementById("researchSearchWrap");
  var searchInput = document.getElementById("researchSearchInput");
  var emptyMsg = document.getElementById("researchEmptyMsg");
  var cards = Array.from(document.querySelectorAll("[data-research-topics]"));
  var activeTopic = "all";

  function syncIndicator() {
    if (!pillWrap || !indicator) return;
    var active = pillWrap.querySelector('.glide-pill[aria-pressed="true"]');
    if (!active) { indicator.style.opacity = "0"; return; }
    indicator.style.opacity = "1";
    indicator.style.width = active.offsetWidth + "px";
    indicator.style.height = active.offsetHeight + "px";
    indicator.style.transform = "translate3d(" + active.offsetLeft + "px, " + active.offsetTop + "px, 0)";
  }

  function applyFilter() {
    var q = (searchInput ? searchInput.value : "").trim().toLowerCase();
    if (searchWrap) searchWrap.classList.toggle("has-value", q.length > 0);
    var shown = 0;
    cards.forEach(function (card) {
      var topics = (card.getAttribute("data-research-topics") || "").toLowerCase();
      var text = (card.textContent || "").toLowerCase();
      var matchTopic = activeTopic === "all" || topics.indexOf(activeTopic) !== -1;
      var matchQuery = !q || text.indexOf(q) !== -1;
      var visible = matchTopic && matchQuery;
      card.hidden = !visible;
      if (visible) shown++;
    });
    if (emptyMsg) emptyMsg.hidden = shown > 0;
  }

  if (pillWrap) {
    pillWrap.querySelectorAll(".glide-pill").forEach(function (btn) {
      btn.addEventListener("click", function () {
        pillWrap.querySelectorAll(".glide-pill").forEach(function (b) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        activeTopic = btn.getAttribute("data-topic") || "all";
        syncIndicator();
        applyFilter();
      });
    });
    window.addEventListener("resize", syncIndicator);
    requestAnimationFrame(syncIndicator);
  }
  if (searchInput) {
    searchInput.addEventListener("input", applyFilter);
  }
})();
