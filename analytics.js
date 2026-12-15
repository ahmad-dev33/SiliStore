/**
 * تتبع زيارات الصفحات ومشاهدات الإعلانات ونقراتها.
 * - يُرسل حدث "زيارة" مرة واحدة مع تحميل الصفحة.
 * - يراقب مساحات الإعلان (.ad-holder). يسجّل "مشاهدة" عند ظهور الإعلان فعلاً على الشاشة.
 * - يسجّل "نقرة" عند الضغط على الإعلان (نقرات iframe تقريبية عبر فقدان تركيز الصفحة).
 * - الخادم يربط الحدث بالحساب المسجّل من رمز الجلسة، لا من بيانات المتصفح.
 */
(function () {
  "use strict";

  const BASE = String(window.SILI_CONFIG?.apiBase || "").replace(/\/+$/, "");
  if (!BASE) return;

  const TOKEN_KEY = "sili_token_v1";
  const VID_KEY = "sili_vid_v1";
  const viewed = new Set();
  const clickTimes = new Map();
  const slots = [];
  const seenSlots = new WeakSet();
  const CLICK_GAP = 1500;
  const VIEW_DELAY = 1500;

  function token() {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function visitorId() {
    try {
      let value = localStorage.getItem(VID_KEY);
      if (!value) {
        value = `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem(VID_KEY, value);
      }
      return value;
    } catch {
      return "";
    }
  }

  function send(event, data = {}) {
    if (event === "ad_view" && data.adId) {
      if (viewed.has(data.adId)) return;
      viewed.add(data.adId);
    }
    const payload = JSON.stringify({
      event,
      path: location.pathname,
      visitorId: visitorId(),
      ...data,
    });
    const headers = { "Content-Type": "application/json" };
    const t = token();
    if (t) headers.Authorization = `Bearer ${t}`;
    try {
      fetch(`${BASE}/api/track`, {
        method: "POST",
        headers,
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      /* تجاهل */
    }
  }

  function adIdOf(slot) {
    if (slot.dataset && slot.dataset.adId) return slot.dataset.adId;
    if (slot.id === "adRailLeft") return "rail-left-160x600";
    if (slot.id === "adRailRight") return "rail-right-160x600";
    if (slot.id === "adBanner") return "banner-300x250";
    if (slot.id === "adWide") return "wide-728x90";
    if (slot.id === "orderAd") return "order-native";
    if (slot.classList.contains("ad-slot")) return "product-native";
    return "ad";
  }

  function holderOf(slot) {
    return slot.querySelector(".ad-holder") || slot;
  }

  function hasContent(holder) {
    if (!holder) return false;
    if (holder.querySelector("iframe, ins, img, a")) return true;
    return Array.from(holder.children || []).some((el) => el.tagName !== "SCRIPT" && el.tagName !== "STYLE");
  }

  function trackClick(adId) {
    const now = Date.now();
    if (now - (clickTimes.get(adId) || 0) < CLICK_GAP) return;
    clickTimes.set(adId, now);
    send("ad_click", { adId });
  }

  function watchSlot(slot) {
    if (!slot || seenSlots.has(slot)) return;
    seenSlots.add(slot);
    const adId = adIdOf(slot);
    let counted = false;
    let timer = null;

    function startViewCount() {
      const holder = holderOf(slot);
      if (counted || !hasContent(holder)) return;
      const rect = slot.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (counted) return;
        const r = slot.getBoundingClientRect();
        const onScreen =
          r.bottom > 0 && r.right > 0 && r.top < (window.innerHeight || 0) && r.left < (window.innerWidth || 0);
        if (!onScreen || !hasContent(holderOf(slot))) return;
        counted = true;
        send("ad_view", { adId });
      }, VIEW_DELAY);
    }

    function stopViewCount() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }

    const holder = holderOf(slot);
    if (holder && typeof MutationObserver === "function") {
      new MutationObserver(startViewCount).observe(holder, { childList: true, subtree: true });
    }
    if (typeof IntersectionObserver === "function") {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) startViewCount();
            else stopViewCount();
          });
        },
        { threshold: 0.4 },
      );
      io.observe(slot);
    }
    [600, 1600, 3000, 6000].forEach((delay) => setTimeout(startViewCount, delay));

    slot.addEventListener("click", () => trackClick(adId), true);
    slots.push({ element: slot, adId });
  }

  function scan() {
    document
      .querySelectorAll("#adRailLeft, #adRailRight, #adBanner, #adWide, #orderAd, .ad-slot[data-ad-id]")
      .forEach(watchSlot);
  }

  /* نقرة على إعلان iframe: الصفحة تفقد التركيز ويصبح الـiframe هو العنصر النشط. */
  window.addEventListener("blur", () => {
    setTimeout(() => {
      const active = document.activeElement;
      if (!active || active.tagName !== "IFRAME") return;
      slots.forEach((entry) => {
        if (entry.element.contains(active)) trackClick(entry.adId);
      });
    }, 0);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scan);
  } else {
    scan();
  }
  if (typeof MutationObserver === "function") {
    new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  }

  send("visit");
})();
