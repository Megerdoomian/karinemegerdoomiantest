/* Preview-Only Feedback & Approval Bar + Modals (Strict CSP — no inline scripts/handlers) */
(function () {
  "use strict";
  if (window.location.pathname.indexOf("/admin") === 0) return;

  var CONFIG = {
  "siteKey": "karinemegerdoomiantest",
  "siteName": "Dr. Karine Megerdoomian",
  "previewMode": "family",
  "palettes": [
    {
      "name": "Current — Editorial Scholar",
      "colors": [
        "#FFFFFF",
        "#000000",
        "#353C95",
        "#9E3B1B"
      ]
    },
    {
      "name": "Warm Academic",
      "colors": [
        "#4A192C",
        "#FAF7F2",
        "#1F2421",
        "#B08D57"
      ]
    },
    {
      "name": "Coastal Modern",
      "colors": [
        "#0F4C5C",
        "#F6F9FA",
        "#1E293B",
        "#C86D51"
      ]
    },
    {
      "name": "Minimalist Monograph",
      "colors": [
        "#141414",
        "#F5F5F0",
        "#D6D1C4",
        "#4B6B5A"
      ]
    },
    {
      "name": "Contemporary Literary",
      "colors": [
        "#1B2440",
        "#FBF9F5",
        "#334155",
        "#C48B3B"
      ]
    }
  ]
};

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null) return;
        if (k === "className") node.className = v;
        else if (k === "textContent") node.textContent = v;
        else if (k === "hidden") node.hidden = Boolean(v);
        else node.setAttribute(k, String(v));
      });
    }
    if (children) {
      children.forEach(function (c) {
        if (c === null || c === undefined) return;
        node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      });
    }
    return node;
  }

  function init() {
    if (document.querySelector(".pfb-root")) return;
    document.body.classList.add("has-preview-bar");

    var root = el("div", { className: "pfb-root", "data-preview-only": "true" });

    // Floating Preview Bar
    var btnOpenFeedback = el("button", {
      type: "button",
      className: "pfb-btn pfb-btn-red",
      "data-pfb-open": "feedback",
      textContent: "Provide Site Feedback Here",
    });
    var btnOpenApproval = el("button", {
      type: "button",
      className: "pfb-btn pfb-btn-green",
      "data-pfb-open": "approval",
      textContent: "Approve Site Design",
    });

    var bar = el(
      "div",
      {
        className: "pfb-bar",
        "data-preview-only": "true",
        role: "region",
        "aria-label": "Preview Review Actions",
      },
      [btnOpenFeedback, btnOpenApproval]
    );
    root.appendChild(bar);

    // ================= FEEDBACK MODAL =================
    var fbBackdrop = el("div", {
      className: "pfb-backdrop",
      hidden: true,
      "data-pfb-modal": "feedback",
    });
    var fbDialog = el("div", {
      className: "pfb-dialog",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "pfb-fb-title",
    });

    var fbClose = el("button", {
      type: "button",
      className: "pfb-close",
      "aria-label": "Close feedback modal",
      textContent: "×",
    });
    var fbHeader = el("div", { className: "pfb-header" }, [
      el("div", null, [
        el("h2", { id: "pfb-fb-title", className: "pfb-title", textContent: "Provide Site Feedback" }),
        el("p", {
          className: "pfb-subtitle",
          textContent: "Share what you love and what you'd like changed on " + CONFIG.siteName + ". Your notes go straight to Eric & the Web Studio team.",
        }),
      ]),
      fbClose,
    ]);

    var fbForm = el("form", { className: "pfb-form", novalidate: "" });

    // 1. Optional Name & Email
    var fbName = el("input", {
      type: "text",
      name: "name",
      className: "pfb-input",
      placeholder: "Your Name (optional)",
      autocomplete: "name",
      maxlength: "120",
    });
    var fbEmail = el("input", {
      type: "email",
      name: "email",
      className: "pfb-input",
      placeholder: "Your Email (optional)",
      autocomplete: "email",
      maxlength: "180",
    });
    fbForm.appendChild(
      el("div", { className: "pfb-row-2" }, [
        el("div", null, [el("label", { className: "pfb-label", textContent: "Your Name (Optional)" }), fbName]),
        el("div", null, [el("label", { className: "pfb-label", textContent: "Your Email (Optional)" }), fbEmail]),
      ])
    );

    // Helper for dynamic 3+ sentence lists
    function makeDynamicList(kind, heading, hint, placeholderPrefix) {
      var list = el("div", { className: "pfb-field-list", "data-pfb-list": kind });
      function addField() {
        var idx = list.children.length + 1;
        var inp = el("input", {
          type: "text",
          name: kind + "[]",
          className: "pfb-input",
          "data-pfb-field": kind,
          placeholder: placeholderPrefix + " #" + idx,
          maxlength: "500",
        });
        list.appendChild(inp);
        return inp;
      }
      addField();
      addField();
      addField();

      var addBtn = el("button", {
        type: "button",
        className: "pfb-add-btn",
        "data-pfb-add": kind,
        textContent: "+ Add another",
      });
      addBtn.addEventListener("click", function () {
        var added = addField();
        added.focus();
      });

      return el("div", { className: "pfb-section" }, [
        el("label", { className: "pfb-label", textContent: heading }),
        el("p", { className: "pfb-hint", textContent: hint }),
        list,
        addBtn,
      ]);
    }

    // 2. Things You Like (3 default + "+")
    fbForm.appendChild(
      makeDynamicList(
        "likes",
        "Things You Like",
        "Add 3 or more sentences about what works well.",
        "Something you like"
      )
    );

    // 3. Things You Don't Like (3 default + "+")
    fbForm.appendChild(
      makeDynamicList(
        "dislikes",
        "Things You Don't Like",
        "Add 3 or more sentences about what you'd like changed.",
        "Something you don't like"
      )
    );

    // 4 & 5. Features to Add / Remove
    var fbFeatAdd = el("textarea", {
      name: "featuresToAdd",
      className: "pfb-textarea",
      placeholder: "Any new sections, tools, galleries, forms, or features you want added...",
      maxlength: "2000",
    });
    var fbFeatRemove = el("textarea", {
      name: "featuresToRemove",
      className: "pfb-textarea",
      placeholder: "Any existing sections or features you want removed or simplified...",
      maxlength: "2000",
    });
    fbForm.appendChild(
      el("div", { className: "pfb-section" }, [
        el("label", { className: "pfb-label", textContent: "Additional features you want" }),
        fbFeatAdd,
        el("label", { className: "pfb-label", textContent: "Features you don't want" }),
        fbFeatRemove,
      ])
    );

    // 6. Navigation hot-button changes
    var fbNavAdd = el("input", {
      type: "text",
      name: "navToAdd",
      className: "pfb-input",
      placeholder: "e.g., Add 'Pricing', 'FAQ', or 'Testimonials' button...",
      maxlength: "600",
    });
    var fbNavRemove = el("input", {
      type: "text",
      name: "navToRemove",
      className: "pfb-input",
      placeholder: "e.g., Remove 'Capabilities' or rename a top nav link...",
      maxlength: "600",
    });
    fbForm.appendChild(
      el("div", { className: "pfb-section" }, [
        el("label", { className: "pfb-label", textContent: "Navigation Hot-Button Changes" }),
        el("label", { className: "pfb-hint", textContent: "Navigation links/buttons to add" }),
        fbNavAdd,
        el("label", { className: "pfb-hint", textContent: "Navigation links/buttons to take away" }),
        fbNavRemove,
      ])
    );

    // 7. Pick a Color Palette (5 sample 4-color palettes)
    var selectedPaletteIndex = 0;
    var paletteCards = [];
    var paletteGroup = el("div", {
      className: "pfb-palettes",
      role: "radiogroup",
      "aria-label": "Choose a 4-color palette",
    });

    CONFIG.palettes.forEach(function (pal, idx) {
      var swatches = el(
        "div",
        { className: "pfb-swatches" },
        pal.colors.map(function (hex) {
          var sw = el("span", { className: "pfb-swatch" });
          sw.style.backgroundColor = hex;
          return el("span", { className: "pfb-swatch-item" }, [
            sw,
            el("span", { className: "pfb-hex", textContent: hex }),
          ]);
        })
      );
      var card = el(
        "button",
        {
          type: "button",
          className: "pfb-palette-card",
          role: "radio",
          "aria-checked": idx === 0 ? "true" : "false",
          "data-pfb-palette": String(idx),
        },
        [el("span", { className: "pfb-palette-name", textContent: (idx + 1) + ". " + pal.name }), swatches]
      );
      card.addEventListener("click", function () {
        selectedPaletteIndex = idx;
        paletteCards.forEach(function (c, i) {
          c.setAttribute("aria-checked", i === idx ? "true" : "false");
        });
      });
      paletteCards.push(card);
      paletteGroup.appendChild(card);
    });

    fbForm.appendChild(
      el("div", { className: "pfb-section" }, [
        el("label", { className: "pfb-label", textContent: "Pick a Color Palette (5 Sample 4-Color Palettes)" }),
        el("p", { className: "pfb-hint", textContent: "Tap the palette direction you prefer for your site." }),
        paletteGroup,
      ])
    );

    // 8. Additional Comments Toggle Button + Expandable Textarea
    var commentsWrap = el("div", { className: "pfb-comments-wrap", hidden: true });
    var fbComments = el("textarea", {
      name: "additionalComments",
      className: "pfb-textarea",
      placeholder: "Any other thoughts, copy tweaks, photos, or questions...",
      maxlength: "2500",
    });
    commentsWrap.appendChild(fbComments);

    var toggleCommentsBtn = el("button", {
      type: "button",
      className: "pfb-toggle-btn",
      "aria-expanded": "false",
      "data-pfb-toggle-comments": "true",
      textContent: "+ Additional Comments",
    });
    toggleCommentsBtn.addEventListener("click", function () {
      var expanded = toggleCommentsBtn.getAttribute("aria-expanded") === "true";
      var next = !expanded;
      toggleCommentsBtn.setAttribute("aria-expanded", next ? "true" : "false");
      toggleCommentsBtn.textContent = next ? "− Hide Additional Comments" : "+ Additional Comments";
      commentsWrap.hidden = !next;
      if (next) fbComments.focus();
    });

    fbForm.appendChild(
      el("div", { className: "pfb-section" }, [toggleCommentsBtn, commentsWrap])
    );

    var fbStatus = el("div", { className: "pfb-status", hidden: true, role: "status", "aria-live": "polite" });
    fbForm.appendChild(fbStatus);

    var fbCancel = el("button", { type: "button", className: "pfb-btn-cancel", textContent: "Cancel" });
    var fbSubmit = el("button", {
      type: "submit",
      className: "pfb-btn pfb-btn-red",
      "data-pfb-submit": "feedback",
      textContent: "Submit Feedback",
    });
    fbForm.appendChild(el("div", { className: "pfb-actions" }, [fbCancel, fbSubmit]));

    fbDialog.appendChild(fbHeader);
    fbDialog.appendChild(fbForm);
    fbBackdrop.appendChild(fbDialog);
    root.appendChild(fbBackdrop);

    // ================= APPROVAL MODAL =================
    var apBackdrop = el("div", {
      className: "pfb-backdrop",
      hidden: true,
      "data-pfb-modal": "approval",
    });
    var apDialog = el("div", {
      className: "pfb-dialog pfb-dialog--compact",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "pfb-ap-title",
    });

    var apClose = el("button", {
      type: "button",
      className: "pfb-close",
      "aria-label": "Close approval modal",
      textContent: "×",
    });
    var apHeader = el("div", { className: "pfb-header" }, [
      el("div", null, [
        el("h2", { id: "pfb-ap-title", className: "pfb-title", textContent: "Approve Site Design" }),
        el("p", {
          className: "pfb-subtitle",
          textContent: "Ready to lock in this design for " + CONFIG.siteName + "? Confirm below to notify Eric immediately.",
        }),
      ]),
      apClose,
    ]);

    var apForm = el("form", { className: "pfb-form", novalidate: "" });
    var apName = el("input", {
      type: "text",
      name: "name",
      className: "pfb-input",
      placeholder: "Your Name (optional)",
      autocomplete: "name",
      maxlength: "120",
    });
    var apEmail = el("input", {
      type: "email",
      name: "email",
      className: "pfb-input",
      placeholder: "Your Email (optional)",
      autocomplete: "email",
      maxlength: "180",
    });
    var apNote = el("textarea", {
      name: "note",
      className: "pfb-textarea",
      placeholder: "Optional note (e.g., preferred launch timing or small final tweak)...",
      maxlength: "1500",
    });

    apForm.appendChild(
      el("div", { className: "pfb-row-2" }, [
        el("div", null, [el("label", { className: "pfb-label", textContent: "Your Name (Optional)" }), apName]),
        el("div", null, [el("label", { className: "pfb-label", textContent: "Your Email (Optional)" }), apEmail]),
      ])
    );
    apForm.appendChild(
      el("div", { className: "pfb-section" }, [
        el("label", { className: "pfb-label", textContent: "Optional Note" }),
        apNote,
      ])
    );

    var apStatus = el("div", { className: "pfb-status", hidden: true, role: "status", "aria-live": "polite" });
    apForm.appendChild(apStatus);

    var apCancel = el("button", { type: "button", className: "pfb-btn-cancel", textContent: "Cancel" });
    var apSubmit = el("button", {
      type: "submit",
      className: "pfb-btn pfb-btn-green",
      "data-pfb-confirm-approval": "true",
      textContent: "Confirm Site Design Approval",
    });
    apForm.appendChild(el("div", { className: "pfb-actions" }, [apCancel, apSubmit]));

    apDialog.appendChild(apHeader);
    apDialog.appendChild(apForm);
    apBackdrop.appendChild(apDialog);
    root.appendChild(apBackdrop);

    document.body.appendChild(root);

    // ================= OPEN / CLOSE LOGIC =================
    var lastTrigger = null;
    function openModal(which, trigger) {
      lastTrigger = trigger || null;
      var target = which === "approval" ? apBackdrop : fbBackdrop;
      target.hidden = false;
      document.body.style.overflow = "hidden";
      var firstInput = target.querySelector("input, textarea, button");
      if (firstInput) firstInput.focus();
    }

    function closeAll() {
      fbBackdrop.hidden = true;
      apBackdrop.hidden = true;
      document.body.style.overflow = "";
      if (lastTrigger && typeof lastTrigger.focus === "function") lastTrigger.focus();
    }

    btnOpenFeedback.addEventListener("click", function () { openModal("feedback", btnOpenFeedback); });
    btnOpenApproval.addEventListener("click", function () { openModal("approval", btnOpenApproval); });
    fbClose.addEventListener("click", closeAll);
    fbCancel.addEventListener("click", closeAll);
    apClose.addEventListener("click", closeAll);
    apCancel.addEventListener("click", closeAll);

    fbBackdrop.addEventListener("click", function (e) { if (e.target === fbBackdrop) closeAll(); });
    apBackdrop.addEventListener("click", function (e) { if (e.target === apBackdrop) closeAll(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && (!fbBackdrop.hidden || !apBackdrop.hidden)) closeAll();
    });

    // ================= SUBMIT HANDLERS =================
    function setStatus(node, ok, msg) {
      node.hidden = false;
      node.className = "pfb-status " + (ok ? "pfb-status--ok" : "pfb-status--err");
      node.textContent = msg;
    }

    fbForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var likes = Array.prototype.slice
        .call(fbForm.querySelectorAll('[data-pfb-field="likes"]'))
        .map(function (i) { return i.value.trim(); })
        .filter(Boolean);
      var dislikes = Array.prototype.slice
        .call(fbForm.querySelectorAll('[data-pfb-field="dislikes"]'))
        .map(function (i) { return i.value.trim(); })
        .filter(Boolean);
      var chosen = CONFIG.palettes[selectedPaletteIndex] || CONFIG.palettes[0];

      var payload = {
        eventType: "feedback",
        previewMode: CONFIG.previewMode,
        pageUrl: window.location.href,
        name: fbName.value.trim(),
        email: fbEmail.value.trim(),
        likes: likes,
        dislikes: dislikes,
        featuresToAdd: fbFeatAdd.value.trim(),
        featuresToRemove: fbFeatRemove.value.trim(),
        navToAdd: fbNavAdd.value.trim(),
        navToRemove: fbNavRemove.value.trim(),
        colorPalette: chosen,
        additionalComments: fbComments.value.trim(),
      };

      fbSubmit.disabled = true;
      fbSubmit.textContent = "Sending...";
      fbStatus.hidden = true;

      fetch("/api/preview-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          if (res.ok && res.data && res.data.ok) {
            setStatus(fbStatus, true, "Thank you! Your feedback has been sent to Eric & the Web Studio team. Reference: " + res.data.id);
            fbSubmit.textContent = "Feedback Sent ✓";
          } else {
            setStatus(fbStatus, false, (res.data && res.data.error) || "Could not send feedback. Please try again.");
            fbSubmit.disabled = false;
            fbSubmit.textContent = "Submit Feedback";
          }
        })
        .catch(function () {
          setStatus(fbStatus, false, "Network error while sending feedback. Please try again.");
          fbSubmit.disabled = false;
          fbSubmit.textContent = "Submit Feedback";
        });
    });

    apForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var payload = {
        eventType: "approval",
        previewMode: CONFIG.previewMode,
        pageUrl: window.location.href,
        name: apName.value.trim(),
        email: apEmail.value.trim(),
        note: apNote.value.trim(),
      };

      apSubmit.disabled = true;
      apSubmit.textContent = "Confirming...";
      apStatus.hidden = true;

      fetch("/api/preview-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          if (res.ok && res.data && res.data.ok) {
            setStatus(apStatus, true, "Approved! Eric has been notified of your site design approval. Reference: " + res.data.id);
            apSubmit.textContent = "Design Approved ✓";
          } else {
            setStatus(apStatus, false, (res.data && res.data.error) || "Could not record approval. Please try again.");
            apSubmit.disabled = false;
            apSubmit.textContent = "Confirm Site Design Approval";
          }
        })
        .catch(function () {
          setStatus(apStatus, false, "Network error while sending approval. Please try again.");
          apSubmit.disabled = false;
          apSubmit.textContent = "Confirm Site Design Approval";
        });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
