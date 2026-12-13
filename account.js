/**
 * حسابات المشترين.
 * - إذا كان apiBase مضبوطاً في config.js: الحساب والطلبات على الخادم (Cloudflare Worker + D1)،
 *   فيعمل الدخول من أي جهاز وتظهر حالة الطلبات.
 * - إذا كان فارغاً: يبقى الحساب في هذا المتصفح فقط (localStorage).
 */
const API_BASE = String(window.SILI_CONFIG?.apiBase || "").replace(/\/+$/, "");
const CLOUD = Boolean(API_BASE);
const TOKEN_KEY = "sili_token_v1";
const ACCOUNT_KEY = "sili_accounts_v1";
const SESSION_KEY = "sili_account_session_v1";

/* عروض تظهر لأصحاب الحسابات. عدّل النص أو أضف عروضاً هنا. */
const MEMBER_OFFERS = [
  {
    title: "🎁 ديرما رول مجاناً مع كل مشد",
    text: "عرض لفترة محدودة: اطلبي أي مشد واحصلي على ديرما رول مجاناً مع طلبك.",
  },
  {
    title: "خصم 10% على الطلب الثاني",
    text: "اكتب كود SILI10 في رسالة واتساب عند الطلب.",
  },
  {
    title: "توصيل مجاني داخل المدينة",
    text: "للطلبات التي تتجاوز 5000 ل.س.",
  },
];

const accountModal = document.getElementById("accountModal");
const accountBtn = document.getElementById("accountBtn");
const accountClose = document.getElementById("accountClose");
const accountGuest = document.getElementById("accountGuest");
const accountSigned = document.getElementById("accountSigned");
const accountName = document.getElementById("accountName");
const accountTitle = document.getElementById("accountTitle");
const accountMeta = document.getElementById("accountMeta");
const accountOrders = document.getElementById("accountOrders");
const accountGuestNote = document.getElementById("accountGuestNote");
const loginMsg = document.getElementById("loginMsg");
const regMsg = document.getElementById("regMsg");
const memberOffers = document.getElementById("memberOffers");
const offersList = document.getElementById("offersList");

const STATUS_LABELS = {
  pending: "بالطريق إليك",
  delivered: "تم الاستلام",
  cancelled: "ملغى",
};

let cloudUser = null;
let cachedOrders = null;

let markReady = () => {};
const readyPromise = new Promise((resolve) => {
  markReady = resolve;
});

/* ---------------- أدوات ---------------- */

function money(value) {
  return `${Number(value || 0).toLocaleString("en-US")} ل.س`;
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

function setToken(value) {
  if (value) localStorage.setItem(TOKEN_KEY, value);
  else localStorage.removeItem(TOKEN_KEY);
}

/** كل النداءات تمر من عميل واحد في api.js. */
function api(path, options = {}) {
  const body = options.body ? JSON.parse(options.body) : undefined;
  return window.SiliApi.request(path, { method: options.method || "GET", body });
}

function normalizePhone(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}

function setAccountMessage(el, message, type = "") {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback ${type}`.trim();
}

/* ---------------- الوضع المحلي ---------------- */

function loadAccounts() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(list) {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(list));
}

async function hashText(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function localProfile() {
  const id = localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  return loadAccounts().find((a) => a.id === id) || null;
}

/* ---------------- الملف الشخصي ---------------- */

function currentProfile() {
  if (CLOUD) return cloudUser;
  return localProfile();
}

function renderOffers() {
  if (!offersList || !memberOffers) return;
  const profile = currentProfile();
  if (!profile) {
    memberOffers.classList.add("hidden");
    return;
  }
  offersList.innerHTML = MEMBER_OFFERS.map((offer) => {
    let text = offer.text;
    if (offer.title.includes("10%") && profile.discount) {
      text = `خصمك الحالي ${profile.discount}% لأنك من عملائنا. اكتب كود SILI10 عند الطلب.`;
    }
    return `
      <article class="offer-card">
        <h3>${offer.title}</h3>
        <p>${text}</p>
      </article>
    `;
  }).join("");
  memberOffers.classList.remove("hidden");
}

function renderOrders() {
  if (!accountOrders) return;
  const profile = currentProfile();
  if (!profile) {
    accountOrders.innerHTML = "";
    return;
  }
  if (!CLOUD) {
    accountOrders.innerHTML =
      '<p class="account-note">سجل الطلبات يعمل بعد ربط الخادم. طلباتك الحالية تُرسل عبر واتساب.</p>';
    return;
  }
  if (!cachedOrders) {
    accountOrders.innerHTML = '<p class="account-note">جارٍ تحميل طلباتك…</p>';
    return;
  }
  if (!cachedOrders.length) {
    accountOrders.innerHTML = '<p class="account-note">لا توجد طلبات بعد. أول طلب سيظهر هنا.</p>';
    return;
  }
  accountOrders.innerHTML = cachedOrders
    .map(
      (order) => `
      <article class="order-card ${order.status}">
        <div class="order-head">
          <strong>طلب ${order.number}</strong>
          <span class="order-status ${order.status}">${STATUS_LABELS[order.status] || order.status}</span>
        </div>
        <ul class="order-items">
          ${order.items
            .map((item) => `<li>${item.name}${item.size ? ` — ${item.size}` : ""} × ${item.qty}</li>`)
            .join("")}
        </ul>
        <div class="order-foot">
          <span>${new Date(order.createdAt).toLocaleDateString("ar-EG")}</span>
          <strong>${money(order.total)}</strong>
        </div>
      </article>
    `,
    )
    .join("");
}

function renderAccount() {
  const profile = currentProfile();
  if (accountGuest) accountGuest.classList.toggle("hidden", Boolean(profile));
  if (accountSigned) accountSigned.classList.toggle("hidden", !profile);
  if (accountTitle) accountTitle.textContent = profile ? "حسابي" : "تسجيل الدخول";
  if (accountName) accountName.textContent = profile ? profile.name : "";
  if (accountBtn) accountBtn.textContent = profile ? `مرحباً ${profile.name.split(" ")[0]}` : "حسابي";
  if (accountGuestNote) {
    accountGuestNote.textContent = CLOUD
      ? "حسابك محفوظ على خادم المتجر، ويعمل من أي جهاز. كلمة المرور مشفّرة."
      : "الحساب محفوظ في هذا المتصفح فقط، ولا تُرسل بياناتك إلى أي مكان.";
  }

  if (accountMeta) {
    if (!profile) {
      accountMeta.textContent = "";
    } else if (CLOUD) {
      const spent = Number(profile.totalSpent || 0);
      accountMeta.innerHTML = `رتبتك: <strong>${profile.tierLabel || "عادية"}</strong> — إجمالي مشترياتك المؤكدة: <strong>${money(
        spent,
      )}</strong>${profile.discount ? ` — خصمك ${profile.discount}%` : ""}<br>رصيد المحفظة: <strong>${money(
        profile.wallet || 0,
      )}</strong> — سلسلة الدخول: <strong>${Number(profile.streak || 0)}</strong> يوم`;
    } else {
      accountMeta.textContent = "سجّل الدخول بعد ربط الخادم لتظهر مشترياتك ورتبتك.";
    }
  }

  renderOrders();
  renderOffers();
  window.dispatchEvent(new CustomEvent("sili-account-change", { detail: profile }));
}

function selectTab(tab) {
  document.querySelectorAll(".account-tabs .tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  document.getElementById("accountLoginForm")?.classList.toggle("hidden", tab !== "login");
  document.getElementById("accountRegisterForm")?.classList.toggle("hidden", tab !== "register");
}

async function loadOrders() {
  if (!CLOUD || !currentProfile()) {
    cachedOrders = null;
    renderOrders();
    return;
  }
  try {
    const data = await api("/api/orders/mine");
    cachedOrders = Array.isArray(data.orders) ? data.orders : [];
    if (data.summary) cloudUser = { ...cloudUser, ...data.summary };
  } catch {
    cachedOrders = [];
  }
  renderAccount();
}

async function restoreSession() {
  if (!CLOUD) {
    renderAccount();
    markReady();
    return;
  }
  if (!getToken()) {
    renderAccount();
    markReady();
    return;
  }
  try {
    const data = await api("/api/auth/me");
    cloudUser = data.user;
    await loadOrders();
  } catch {
    setToken("");
    cloudUser = null;
    renderAccount();
  } finally {
    markReady();
  }
}

function openAccount() {
  renderAccount();
  if (accountModal && typeof accountModal.showModal === "function") accountModal.showModal();
  if (CLOUD && currentProfile()) loadOrders();
}

/* واجهة صغيرة تستخدمها بقية ملفات الموقع */
window.SiliAccount = {
  get profile() {
    return currentProfile();
  },
  get token() {
    return getToken();
  },
  get cloud() {
    return CLOUD;
  },
  refresh() {
    if (CLOUD && currentProfile()) loadOrders();
  },
  /** يحدّث بيانات الحساب (المحفظة والسلسلة) من الخادم ثم يعيد رسم الواجهة. */
  async refreshProfile() {
    if (!CLOUD || !getToken()) return currentProfile();
    const data = await api("/api/auth/me");
    cloudUser = data.user;
    renderAccount();
    return cloudUser;
  },
  /** ينتهي بعد استعادة الجلسة من الخادم (أو فوراً في الوضع المحلي). */
  get ready() {
    return readyPromise;
  },
  /** يفتح نافذة الحساب. tab = "login" أو "register". */
  open(tab) {
    openAccount();
    if (tab) selectTab(tab);
  },
  rememberContact(data) {
    if (!data) return;
    if (CLOUD) return;
    const profile = localProfile();
    if (!profile) return;
    const list = loadAccounts();
    const index = list.findIndex((a) => a.id === profile.id);
    if (index < 0) return;
    if (data.name) list[index].name = data.name;
    if (data.phone) list[index].phone = normalizePhone(data.phone);
    if (data.address) list[index].address = data.address;
    saveAccounts(list);
    renderAccount();
  },
};

/* ---------------- النماذج ---------------- */

async function handleRegister(event) {
  event.preventDefault();
  const name = document.getElementById("regName").value.trim();
  const phone = normalizePhone(document.getElementById("regPhone").value);
  const address = document.getElementById("regAddress").value.trim();
  const password = document.getElementById("regPassword").value;

  if (name.length < 2) return setAccountMessage(regMsg, "اكتب اسمك.", "error");
  if (phone.length < 7) return setAccountMessage(regMsg, "رقم الجوال غير صحيح.", "error");
  if (password.length < (CLOUD ? 6 : 4))
    return setAccountMessage(regMsg, CLOUD ? "كلمة المرور 6 أحرف على الأقل." : "كلمة المرور قصيرة.", "error");

  const button = event.target.querySelector("button[type=submit]");
  if (button) button.disabled = true;

  try {
    if (CLOUD) {
      setAccountMessage(regMsg, "جارٍ إنشاء الحساب…");
      const data = await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, phone, address, password }),
      });
      setToken(data.token);
      cloudUser = data.user;
      cachedOrders = [];
    } else {
      const accounts = loadAccounts();
      if (accounts.some((a) => a.phone === phone)) {
        setAccountMessage(regMsg, "هذا الرقم مسجل مسبقاً. استخدم الدخول.", "error");
        selectTab("login");
        return;
      }
      const account = {
        id: `a${Date.now().toString(36)}`,
        name,
        phone,
        address,
        passwordHash: await hashText(password),
        createdAt: new Date().toISOString(),
      };
      accounts.push(account);
      saveAccounts(accounts);
      localStorage.setItem(SESSION_KEY, account.id);
    }

    document.getElementById("accountRegisterForm").reset();
    setAccountMessage(regMsg, "");
    renderAccount();
    accountModal.close();
  } catch (error) {
    setAccountMessage(regMsg, error.message, "error");
  } finally {
    if (button) button.disabled = false;
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const phone = normalizePhone(document.getElementById("loginPhone").value);
  const password = document.getElementById("loginPassword").value;
  const button = event.target.querySelector("button[type=submit]");
  if (button) button.disabled = true;

  try {
    if (CLOUD) {
      setAccountMessage(loginMsg, "جارٍ التحقق…");
      const data = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ phone, password }),
      });
      setToken(data.token);
      cloudUser = data.user;
      cachedOrders = null;
      document.getElementById("accountLoginForm").reset();
      setAccountMessage(loginMsg, "");
      renderAccount();
      accountModal.close();
    } else {
      const hash = await hashText(password);
      const account = loadAccounts().find((a) => a.phone === phone && a.passwordHash === hash);
      if (!account) {
        setAccountMessage(loginMsg, "الرقم أو كلمة المرور غير صحيحة.", "error");
        return;
      }
      localStorage.setItem(SESSION_KEY, account.id);
      document.getElementById("accountLoginForm").reset();
      setAccountMessage(loginMsg, "");
      renderAccount();
      accountModal.close();
    }
  } catch (error) {
    setAccountMessage(loginMsg, error.message, "error");
  } finally {
    if (button) button.disabled = false;
  }
}

async function handleLogout() {
  if (CLOUD && getToken()) {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      /* الجلسة قد تكون منتهية */
    }
  }
  setToken("");
  cloudUser = null;
  cachedOrders = null;
  localStorage.removeItem(SESSION_KEY);
  accountModal?.close();
  renderAccount();
}

function setupAccount() {
  if (!accountModal) return;

  accountBtn?.addEventListener("click", openAccount);
  accountClose?.addEventListener("click", () => accountModal.close());
  accountModal.addEventListener("click", (event) => {
    if (event.target === accountModal) accountModal.close();
  });

  document.querySelectorAll(".account-tabs .tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => selectTab(btn.dataset.tab));
  });

  document.getElementById("accountRegisterForm")?.addEventListener("submit", handleRegister);
  document.getElementById("accountLoginForm")?.addEventListener("submit", handleLogin);
  document.getElementById("accountLogout")?.addEventListener("click", handleLogout);

  document.getElementById("accountOffers")?.addEventListener("click", () => {
    accountModal.close();
    document.getElementById("memberOffers")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  restoreSession();
}

setupAccount();
