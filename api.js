/**
 * عميل واحد لكل نداءات الخادم.
 * كل ملفات الواجهة تستخدم window.SiliApi ولا تكرّر fetch.
 * رابط الخادم يأتي من config.js (apiBase).
 */
(function () {
  "use strict";

  const BASE = String(window.SILI_CONFIG?.apiBase || "").replace(/\/+$/, "");
  const TOKEN_KEY = "sili_token_v1";

  function token() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  async function request(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
    const current = token();
    if (current) headers.Authorization = `Bearer ${current}`;

    const init = { method: options.method || "GET", headers };
    if (options.body !== undefined) init.body = JSON.stringify(options.body);

    const response = await fetch(`${BASE}${path}`, init);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `خطأ من الخادم (${response.status}).`);
    return data;
  }

  window.SiliApi = {
    get base() {
      return BASE;
    },
    /** هل الخادم مربوط؟ إذا لا، يعمل الموقع بوضع واتساب فقط. */
    get enabled() {
      return Boolean(BASE);
    },
    request,
    get: (path) => request(path),
    post: (path, body) => request(path, { method: "POST", body }),
    /** إنشاء طلب جديد. items = [{ id, code, name, size, qty, price }] */
    createOrder: (order) => request("/api/orders", { method: "POST", body: order }),
    myOrders: () => request("/api/orders/mine"),
    /** تتبع طلب برقمه ورقم الجوال (بدون تسجيل دخول). */
    trackOrder: (number, phone) =>
      request(`/api/orders/track?number=${encodeURIComponent(number)}&phone=${encodeURIComponent(phone)}`),
    /** حالة المحفظة والمكافآت اليومية. */
    rewards: () => request("/api/rewards"),
    checkin: () => request("/api/rewards/checkin", { method: "POST" }),
    adReward: () => request("/api/rewards/ad", { method: "POST" }),
  };
})();
