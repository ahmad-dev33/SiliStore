/**
 * حسابات الزوار — تُحفظ في هذا المتصفح فقط (localStorage).
 * لتسجيل دخول يعمل على كل الأجهزة تحتاج خدمة بحساب سحابي (مثل Supabase).
 */
const ACCOUNT_KEY = "sili_accounts_v1";
const SESSION_KEY = "sili_account_session_v1";

/* عروض تظهر لأصحاب الحسابات. عدّل النص أو أضف عروضاً هنا. */
const MEMBER_OFFERS = [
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
const loginMsg = document.getElementById("loginMsg");
const regMsg = document.getElementById("regMsg");
const memberOffers = document.getElementById("memberOffers");
const offersList = document.getElementById("offersList");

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

function currentProfile() {
  const id = localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  return loadAccounts().find((a) => a.id === id) || null;
}

function normalizePhone(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}

async function hashText(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function setAccountMessage(el, message, type = "") {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback ${type}`.trim();
}

function renderOffers() {
  if (!offersList || !memberOffers) return;
  const profile = currentProfile();
  if (!profile) {
    memberOffers.classList.add("hidden");
    return;
  }
  offersList.innerHTML = MEMBER_OFFERS.map(
    (offer) => `
      <article class="offer-card">
        <h3>${offer.title}</h3>
        <p>${offer.text}</p>
      </article>
    `,
  ).join("");
  memberOffers.classList.remove("hidden");
}

function renderAccount() {
  const profile = currentProfile();
  if (accountGuest) accountGuest.classList.toggle("hidden", Boolean(profile));
  if (accountSigned) accountSigned.classList.toggle("hidden", !profile);
  if (accountTitle) accountTitle.textContent = profile ? "حسابي" : "تسجيل الدخول";
  if (accountName) accountName.textContent = profile ? profile.name : "";
  if (accountBtn) accountBtn.textContent = profile ? `مرحباً ${profile.name.split(" ")[0]}` : "حسابي";
  renderOffers();
  window.dispatchEvent(new CustomEvent("sili-account-change", { detail: profile }));
}

function selectTab(tab) {
  document.querySelectorAll(".account-tabs .tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  document.getElementById("accountLoginForm").classList.toggle("hidden", tab !== "login");
  document.getElementById("accountRegisterForm").classList.toggle("hidden", tab !== "register");
}

function openAccount() {
  renderAccount();
  if (accountModal && typeof accountModal.showModal === "function") accountModal.showModal();
}

/* واجهة صغيرة تستخدمها بقية ملفات الموقع */
window.SiliAccount = {
  get profile() {
    return currentProfile();
  },
  rememberContact(data) {
    const profile = currentProfile();
    if (!profile || !data) return;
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

  document.getElementById("accountRegisterForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.getElementById("regName").value.trim();
    const phone = normalizePhone(document.getElementById("regPhone").value);
    const address = document.getElementById("regAddress").value.trim();
    const password = document.getElementById("regPassword").value;

    if (name.length < 2) return setAccountMessage(regMsg, "اكتب اسمك.", "error");
    if (phone.length < 7) return setAccountMessage(regMsg, "رقم الجوال غير صحيح.", "error");
    if (password.length < 4) return setAccountMessage(regMsg, "كلمة المرور قصيرة.", "error");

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
    document.getElementById("accountRegisterForm").reset();
    setAccountMessage(regMsg, "");
    renderAccount();
    accountModal.close();
  });

  document.getElementById("accountLoginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const phone = normalizePhone(document.getElementById("loginPhone").value);
    const password = document.getElementById("loginPassword").value;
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
  });

  document.getElementById("accountLogout")?.addEventListener("click", () => {
    localStorage.removeItem(SESSION_KEY);
    accountModal.close();
    renderAccount();
  });

  document.getElementById("accountOffers")?.addEventListener("click", () => {
    accountModal.close();
    document.getElementById("memberOffers")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  renderAccount();
}

setupAccount();
