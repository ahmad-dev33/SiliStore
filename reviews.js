/**
 * تقييمات المنتجات: قراءة وعرض وإرسال.
 * يعمل على صفحات المنتجات فقط (قسم #reviews مع data-product-id).
 */
(function () {
  "use strict";

  var root = document.getElementById("reviews");
  if (!root) return;
  var productId = root.getAttribute("data-product-id") || "";
  var api = window.SiliApi;
  if (!api || !api.enabled || !productId) return;

  var TOKEN_KEY = "sili_token_v1";
  var summaryEl = document.getElementById("reviewSummary");
  var listEl = document.getElementById("reviewList");
  var form = document.getElementById("reviewForm");
  var starsEl = document.getElementById("reviewStars");
  var commentEl = document.getElementById("reviewComment");
  var msgEl = document.getElementById("reviewMsg");
  var loginLink = document.getElementById("reviewLoginLink");
  var rating = 0;
  var busy = false;

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function starsText(n) {
    var full = Math.round(Number(n) || 0);
    if (full < 0) full = 0;
    if (full > 5) full = 5;
    return "★★★★★".slice(0, full) + "☆☆☆☆☆".slice(0, 5 - full);
  }

  function setMsg(text, isError) {
    if (!msgEl) return;
    msgEl.textContent = text || "";
    msgEl.style.color = isError ? "#b3261e" : "";
  }

  /* إضافة ملخص النجوم إلى بيانات JSON-LD للمنتج حتى تظهر النجوم في Google. */
  function injectRating(average, count) {
    try {
      var scripts = document.querySelectorAll('script[type="application/ld+json"]');
      for (var i = 0; i < scripts.length; i += 1) {
        var data = JSON.parse(scripts[i].textContent);
        var graph = data && data["@graph"];
        if (!Array.isArray(graph)) continue;
        var product = graph.filter(function (n) { return n && n["@type"] === "Product"; })[0];
        if (!product) continue;
        product.aggregateRating = {
          "@type": "AggregateRating",
          ratingValue: average,
          reviewCount: count,
          bestRating: 5,
          worstRating: 1,
        };
        scripts[i].textContent = JSON.stringify(data);
        return;
      }
    } catch (e) {
      /* نتجاهل أي خطأ في القراءة. */
    }
  }

  function render(data) {
    var count = Number(data.count || 0);
    var average = Number(data.average || 0);
    var reviews = Array.isArray(data.reviews) ? data.reviews : [];

    if (!count) {
      summaryEl.innerHTML = '<span class="muted">لا توجد تقييمات بعد. كن أول من يقيّم هذا المنتج.</span>';
    } else {
      summaryEl.innerHTML =
        '<span class="review-stars-static" aria-hidden="true">' + starsText(average) + "</span>" +
        "<strong>" + average.toFixed(1) + " من 5</strong>" +
        "<span>· " + count + " تقييم</span>";
      injectRating(average, count);
    }

    listEl.innerHTML = reviews.slice(0, 10).map(function (r) {
      var date = String(r.createdAt || "").slice(0, 10);
      return '<article class="review-item">' +
        "<strong>" + esc(r.name || "مشتري") + "</strong>" +
        '<span class="review-stars-static" aria-label="' + esc(r.rating) + ' من 5">' + starsText(r.rating) + "</span>" +
        (r.comment ? "<p>" + esc(r.comment) + "</p>" : "") +
        (date ? "<time>" + esc(date) + "</time>" : "") +
        "</article>";
    }).join("");
  }

  function syncAuth() {
    var hasToken = false;
    try { hasToken = Boolean(localStorage.getItem(TOKEN_KEY)); } catch (e) { hasToken = false; }
    if (form) form.classList.toggle("hidden", !hasToken);
    if (loginLink) loginLink.parentNode.classList.toggle("hidden", hasToken);
  }

  function paintStars() {
    if (!starsEl) return;
    starsEl.querySelectorAll(".star").forEach(function (b) {
      b.classList.toggle("on", Number(b.dataset.star) <= rating);
      b.setAttribute("aria-checked", String(Number(b.dataset.star) === rating));
    });
  }

  function load() {
    return api.get("/api/reviews?product=" + encodeURIComponent(productId))
      .then(render)
      .catch(function () {
        summaryEl.innerHTML = '<span class="muted">تعذر تحميل التقييمات.</span>';
      });
  }

  if (starsEl) {
    starsEl.addEventListener("click", function (e) {
      var btn = e.target.closest(".star");
      if (!btn) return;
      rating = Number(btn.dataset.star) || 0;
      paintStars();
    });
  }

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      if (!rating) return setMsg("اختر عدد النجوم أولاً.", true);
      busy = true;
      setMsg("جارٍ إرسال تقييمك…");
      var btn = document.getElementById("reviewSubmit");
      if (btn) btn.disabled = true;
      api.post("/api/reviews", { productId: productId, rating: rating, comment: commentEl ? commentEl.value : "" })
        .then(function () {
          rating = 0;
          paintStars();
          if (commentEl) commentEl.value = "";
          setMsg("شكراً لك! تم نشر تقييمك.");
          return load();
        })
        .catch(function (err) {
          setMsg(err && err.message ? err.message : "تعذر إرسال التقييم.", true);
        })
        .then(function () {
          busy = false;
          if (btn) btn.disabled = false;
        });
    });
  }

  syncAuth();
  paintStars();
  load();
})();
