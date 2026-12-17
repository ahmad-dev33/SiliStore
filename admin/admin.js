const AUTH_SESSION_KEY = "corset_admin_auth";
const DEFAULT_API_BASE = String(window.SILI_CONFIG?.apiBase || "https://sili-api.ahmad-dana963.workers.dev").replace(/\/+$/, "");
const DRAFT_STORAGE_KEY = "corset_admin_products_draft";
const GH_SETTINGS_KEY = "corset_gh_settings_v1";
const STALE_KEY = "corset_pending_publish_v1";

const loginScreen = document.getElementById("loginScreen");
const adminApp = document.getElementById("adminApp");
const loginForm = document.getElementById("loginForm");
const loginFeedback = document.getElementById("loginFeedback");
const passwordInput = document.getElementById("passwordInput");

const productForm = document.getElementById("productForm");
const formTitle = document.getElementById("formTitle");
const formFeedback = document.getElementById("formFeedback");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const productsTableBody = document.getElementById("productsTableBody");
const emptyState = document.getElementById("emptyState");

const imageInput = document.getElementById("image");
const imageFileInput = document.getElementById("imageFile");
const imagePreview = document.getElementById("imagePreview");
const imageHint = document.getElementById("imageHint");
const sectionInput = document.getElementById("section");
const tagsInput = document.getElementById("tags");
const sectionOptions = document.getElementById("sectionOptions");
const DEFAULT_SECTIONS = ["أجهزة", "مشدات", "منتجات أخرى"];
const ghFeedback = document.getElementById("ghFeedback");
const toast = document.getElementById("toast");
const publishBanner = document.getElementById("publishBanner");

let products = [];
const adminFilters = { query: "", status: "all", section: "all", category: "all" };
let toastTimer = null;
let pendingImage = null; // { dataUrl, base64 }

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(message, type = "") {
  if (!toast || !message) return;
  toast.textContent = message;
  toast.className = `toast ${type}`.trim();
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, type === "error" ? 9000 : 5000);
}

function setFeedback(el, message, type = "") {
  if (!el) return;
  el.textContent = message;
  el.className = `feedback ${type}`.trim();
  if (message && (type === "success" || type === "error")) showToast(message, type);
}

function normalizeImagePath(src) {
  const value = String(src || "").trim();
  if (!value) return "";
  if (/^(https?:|data:|blob:|\/)/i.test(value)) return value;
  if (value.startsWith("../") || value.startsWith("./")) return value;
  return `../${value}`;
}

function loadProducts() {
  const draft = localStorage.getItem(DRAFT_STORAGE_KEY);
  if (draft) {
    try {
      const parsed = JSON.parse(draft);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* ignore invalid draft */ }
  }
  return Array.isArray(window.STORE_PRODUCTS) ? structuredClone(window.STORE_PRODUCTS) : [];
}

function saveDraft() {
  localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(products));
  markStale(true);
}

function markStale(stale) {
  if (stale) localStorage.setItem(STALE_KEY, "1");
  else localStorage.removeItem(STALE_KEY);
  updatePublishBanner();
}

function updatePublishBanner() {
  if (!publishBanner) return;
  const ready = isGhReady(loadGhSettings());
  const stale = localStorage.getItem(STALE_KEY) === "1";

  if (!ready) {
    publishBanner.textContent = "إعدادات النشر غير مكتملة: افتح قسم «النشر التلقائي إلى GitHub» والصق التوكن ثم احفظ الإعدادات.";
    publishBanner.className = "publish-banner warn";
    return;
  }
  if (stale) {
    publishBanner.textContent = "توجد تغييرات محفوظة في هذا المتصفح فقط ولم تُنشر بعد. اضغط «نشر على GitHub».";
    publishBanner.className = "publish-banner warn";
    return;
  }
  publishBanner.textContent = "كل التغييرات منشورة على GitHub والموقع محدّث.";
  publishBanner.className = "publish-banner ok";
}

function clearDraft() {
  localStorage.removeItem(DRAFT_STORAGE_KEY);
}

function uid() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/* أسماء ملفات الصور */

function slugName(value) {
  return String(value || "")
    .trim()
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/[\s_]+/g, "-")
    .replace(/[^\w\u0600-\u06FF-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .toLowerCase();
}

function baseName(path) {
  const file = String(path || "").split("?")[0].split("/").pop() || "";
  return file.replace(/\.[a-z0-9]{1,5}$/i, "");
}

function extensionOf(path) {
  const match = String(path || "").match(/(\.[a-z0-9]{1,5})$/i);
  return match ? match[1].toLowerCase() : ".jpg";
}

function isRepoRootFile(path) {
  const value = String(path || "").trim();
  return Boolean(value) && !/^(https?:|data:|blob:|\/|\.\.?\/)/i.test(value) && !value.includes("/");
}

function uniqueImageName(base, productId, current) {
  const slug = slugName(base) || "product";
  const candidate = `${slug}.jpg`;
  const used = products.some((p) => p.id !== productId && baseName(p.image) === slug && isRepoRootFile(p.image));
  if (!used || candidate === current) return candidate;
  return `${slug}-${Date.now().toString(36)}.jpg`;
}

function getSections() {
  const list = Array.isArray(window.STORE_SECTIONS) ? window.STORE_SECTIONS.slice() : [];
  products.forEach((p) => {
    if (p.section && !list.includes(p.section)) list.push(p.section);
  });
  DEFAULT_SECTIONS.forEach((s) => {
    if (!list.includes(s)) list.push(s);
  });
  return list;
}

function renderSectionOptions() {
  if (!sectionOptions) return;
  sectionOptions.innerHTML = getSections().map((s) => `<option value="${escapeHtml(s)}"></option>`).join("");
}

/* ---------------- إعدادات GitHub ---------------- */

function loadGhSettings() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(GH_SETTINGS_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveGhSettings(settings) {
  sessionStorage.setItem(GH_SETTINGS_KEY, JSON.stringify(settings));
}

function isGhReady(settings) {
  return Boolean(settings && settings.owner && settings.repo && settings.token);
}

function ghHeaders(settings) {
  return {
    Authorization: `Bearer ${settings.token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function ghContentsUrl(settings, path, ref) {
  const owner = encodeURIComponent(String(settings.owner).trim());
  const repo = encodeURIComponent(String(settings.repo).trim());
  const safePath = String(path).split("/").map(encodeURIComponent).join("/");
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  return `https://api.github.com/repos/${owner}/${repo}/contents/${safePath}${query}`;
}

async function ghErrorMessage(response) {
  let detail = "";
  try {
    const body = await response.json();
    detail = body && body.message ? body.message : "";
  } catch { /* ignore */ }

  if (response.status === 401) return "التوكن غير صحيح أو منتهي. أنشئ توكن جديداً.";
  if (response.status === 403) return "التوكن لا يملك صلاحية الكتابة على المستودع (Contents: Read and write).";
  if (response.status === 404) return "لم أجد المستودع أو الملف. تحقق من اسم المستخدم واسم المستودع.";
  if (response.status === 409) return "تعارض في التحديث. أعد المحاولة بعد ثوانٍ.";
  return `فشل الاتصال بـ GitHub (${response.status}). ${detail}`.trim();
}

function toBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function ghPutFile(settings, path, base64Content, message) {
  const branch = String(settings.branch || "main").trim() || "main";

  let sha = null;
  const head = await fetch(ghContentsUrl(settings, path, branch), { headers: ghHeaders(settings) });
  if (head.ok) {
    const data = await head.json();
    sha = data.sha;
  } else if (head.status !== 404) {
    throw new Error(await ghErrorMessage(head));
  }

  const response = await fetch(ghContentsUrl(settings, path), {
    method: "PUT",
    headers: { ...ghHeaders(settings), "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      content: base64Content,
      branch,
      ...(sha ? { sha } : {}),
    }),
  });

  if (!response.ok) throw new Error(await ghErrorMessage(response));
  return response.json();
}

function buildProductsFileContent() {
  return `/**\n * ملف المنتجات — هذا هو المصدر الأساسي لمنتجات المتجر.\n * تم تصديره من لوحة التحكم /admin\n * تاريخ التصدير: ${new Date().toLocaleString("ar-SA")}\n */\nwindow.STORE_SECTIONS = ${JSON.stringify(getSections(), null, 2)};\n\nwindow.STORE_PRODUCTS = ${JSON.stringify(products, null, 2)};\n`;
}

let isPublishing = false;

async function publishProducts() {
  if (isPublishing) return false;
  const settings = loadGhSettings();
  if (!isGhReady(settings)) {
    const message = "أكمل إعدادات النشر: الصق التوكن في قسم «النشر التلقائي إلى GitHub» ثم اضغط حفظ الإعدادات.";
    setFeedback(ghFeedback, message, "error");
    document.getElementById("githubForm").scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("ghToken").focus({ preventScroll: true });
    return false;
  }

  isPublishing = true;
  const publishBtn = document.getElementById("publishBtn");
  const publishBtnForm = document.getElementById("publishBtnForm");
  const saveBtn = document.getElementById("saveProductBtn");
  if (publishBtn) { publishBtn.disabled = true; publishBtn.textContent = "جارٍ النشر... انتظر"; }
  if (publishBtnForm) { publishBtnForm.disabled = true; publishBtnForm.textContent = "جارٍ النشر... انتظر"; }
  if (saveBtn) saveBtn.disabled = true;
  setFeedback(ghFeedback, "جارٍ النشر... انتظر (قد يستغرق بضع ثوانٍ).");
  setFeedback(formFeedback, "جارٍ النشر... انتظر (قد يستغرق بضع ثوانٍ).");

  try {
    await ghPutFile(settings, "products.js", toBase64Utf8(buildProductsFileContent()), "تحديث المنتجات من لوحة التحكم");
    clearDraft();
    markStale(false);
    const time = new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    setFeedback(ghFeedback, `تم النشر ${time}. يظهر التحديث في المتجر خلال دقيقة تقريباً.`, "success");
    return true;
  } catch (error) {
    setFeedback(ghFeedback, error.message || "تعذر النشر.", "error");
    return false;
  } finally {
    isPublishing = false;
    const publishBtn = document.getElementById("publishBtn");
    const publishBtnForm = document.getElementById("publishBtnForm");
    const saveBtn = document.getElementById("saveProductBtn");
    if (publishBtn) { publishBtn.disabled = false; publishBtn.textContent = "نشر على GitHub"; }
    if (publishBtnForm) { publishBtnForm.disabled = false; publishBtnForm.textContent = "نشر على GitHub"; }
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function testGhConnection() {
  const settings = readGhForm();
  if (!settings.owner || !settings.repo || !settings.token) {
    setFeedback(ghFeedback, "أكمل اسم المستخدم واسم المستودع والتوكن.", "error");
    return;
  }
      setFeedback(ghFeedback, "جارٍ اختبار الاتصال...");
    showToast("جارٍ اختبار الاتصال...");
  try {
    const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`, {
      headers: ghHeaders(settings),
    });
    if (!response.ok) throw new Error(await ghErrorMessage(response));
    const repo = await response.json();
    const canWrite = repo.permissions && repo.permissions.push !== false;
    setFeedback(
      ghFeedback,
      canWrite
        ? `الاتصال ناجح: ${repo.full_name} — الفرع ${repo.default_branch}.`
        : `الاتصال ناجح لكن التوكن للقراءة فقط. أنشئ توكن بصلاحية Contents: Read and write.`,
      canWrite ? "success" : "error",
    );
  } catch (error) {
    setFeedback(ghFeedback, error.message || "تعذر الاتصال.", "error");
  }
}

function readGhForm() {
  return {
    owner: document.getElementById("ghOwner").value.trim(),
    repo: document.getElementById("ghRepo").value.trim(),
    branch: document.getElementById("ghBranch").value.trim() || "main",
    token: document.getElementById("ghToken").value.trim(),
  };
}

function fillGhForm() {
  const settings = loadGhSettings();
  document.getElementById("ghOwner").value = settings.owner || "ahmad-dev33";
  document.getElementById("ghRepo").value = settings.repo || "SiliStore";
  document.getElementById("ghBranch").value = settings.branch || "main";
  document.getElementById("ghToken").value = settings.token || "";
}

/* ---------------- الصور ---------------- */

function showImagePreview(src) {
  if (!src) {
    imagePreview.hidden = true;
    imagePreview.removeAttribute("src");
    return;
  }
  imagePreview.src = normalizeImagePath(src);
  imagePreview.hidden = false;
}

function clearPendingImage() {
  pendingImage = null;
  imageFileInput.value = "";
}

function removeImage() {
  clearPendingImage();
  imageInput.value = "";
  showImagePreview("");
  imageHint.textContent = "لا توجد صورة. اختر صورة من الجهاز.";
}

function suggestImageName(product) {
  return slugName(product.code) || slugName(product.name) || "product";
}

async function compressImage(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
    reader.readAsDataURL(file);
  });

  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("ملف الصورة غير صالح."));
    img.src = dataUrl;
  });

  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

async function handleImageFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    setFeedback(formFeedback, "اختر ملف صورة (JPG أو PNG).", "error");
    return;
  }
  setFeedback(formFeedback, "جارٍ تجهيز الصورة...");
  try {
    const dataUrl = await compressImage(file);
    pendingImage = { dataUrl, base64: dataUrl.split(",")[1] || "" };
    showImagePreview(dataUrl);
    imageHint.textContent = "صورة جاهزة. ستُرفع إلى GitHub باسم قصير من رمز المنتج.";
    setFeedback(formFeedback, "");
  } catch (error) {
    setFeedback(formFeedback, error.message || "تعذر تجهيز الصورة.", "error");
  }
}

async function uploadPendingImage(settings, product, fileName) {
  const name = fileName || `${suggestImageName(product)}.jpg`;
  await ghPutFile(settings, name, pendingImage.base64, `إضافة صورة المنتج: ${product.name || name}`);
  return name;
}

/* ---------------- العرض ---------------- */

/**
 * عرض المنتج: حقل offer هو المصدر. المنتجات القديمة بلا الحقل
 * يظهر لها عرض الديرما رول إن لم تكن من الأجهزة، مثل المتجر.
 */
function legacyOffer(product) {
  if (product.freeGift === false) return "";
  const label = `${product.section || ""} ${product.category || ""}`;
  return /اجهزة|أجهزة|جهاز/.test(label) ? "" : "ديرما رول مجاناً";
}

function effectiveOffer(product) {
  return typeof product.offer === "string" ? product.offer.trim() : legacyOffer(product);
}

function updateStats() {
  const total = products.length;
  const available = products.filter((p) => p.available !== false).length;
  document.getElementById("statTotal").textContent = String(total);
  document.getElementById("statAvailable").textContent = String(available);
  document.getElementById("statHidden").textContent = String(total - available);
}

function normalizeSearchText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqueSorted(values) {
  return [...new Set(values.map((v) => String(v || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
}

function renderAdminFilterOptions() {
  const sectionSelect = document.getElementById("adminSectionFilter");
  const categorySelect = document.getElementById("adminCategoryFilter");
  if (sectionSelect) {
    const sections = uniqueSorted(products.map((p) => p.section || p.category || ""));
    sectionSelect.innerHTML = '<option value="all">كل الأقسام</option>' + sections.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    sectionSelect.value = sections.includes(adminFilters.section) ? adminFilters.section : "all";
    adminFilters.section = sectionSelect.value;
  }
  if (categorySelect) {
    const categories = uniqueSorted(products.map((p) => p.category || ""));
    categorySelect.innerHTML = '<option value="all">كل الفئات</option>' + categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    categorySelect.value = categories.includes(adminFilters.category) ? adminFilters.category : "all";
    adminFilters.category = categorySelect.value;
  }
}

function adminProductMatches(product) {
  if (adminFilters.status === "available" && product.available === false) return false;
  if (adminFilters.status === "hidden" && product.available !== false) return false;
  if (adminFilters.section !== "all" && (product.section || product.category || "") !== adminFilters.section) return false;
  if (adminFilters.category !== "all" && (product.category || "") !== adminFilters.category) return false;
  const query = normalizeSearchText(adminFilters.query);
  if (!query) return true;
  const haystack = normalizeSearchText([
    product.name,
    product.code,
    product.description,
    product.category,
    product.section,
    Array.isArray(product.tags) ? product.tags.join(" ") : product.tags || "",
    product.badge,
    product.price,
    product.offer,
    effectiveOffer(product),
  ].join(" "));
  return query.split(" ").every((word) => haystack.includes(word));
}

function renderProducts() {
  updateStats();
  renderSectionOptions();
  renderAdminFilterOptions();
  const filterCount = document.getElementById("adminFilterCount");
  const clearFilters = document.getElementById("adminClearFilters");
  if (!products.length) {
    productsTableBody.innerHTML = "";
    emptyState.textContent = "لا توجد منتجات حالياً. أضف منتجاً من النموذج أعلاه.";
    emptyState.classList.remove("hidden");
    if (filterCount) filterCount.textContent = "";
    clearFilters?.classList.add("hidden");
    return;
  }

  const filtered = products
    .map((product, index) => ({ product, index }))
    .filter(({ product }) => adminProductMatches(product));
  const hasFilters =
    Boolean(normalizeSearchText(adminFilters.query)) ||
    adminFilters.status !== "all" ||
    adminFilters.section !== "all" ||
    adminFilters.category !== "all";
  clearFilters?.classList.toggle("hidden", !hasFilters);
  if (filterCount) {
    filterCount.textContent = hasFilters ? `عرض ${filtered.length} من ${products.length} منتج` : `إجمالي المنتجات: ${products.length}`;
  }
  if (!filtered.length) {
    productsTableBody.innerHTML = "";
    emptyState.textContent = "لا توجد منتجات مطابقة للبحث أو الفلاتر. جرّب كلمات أخرى أو امسح الفلاتر.";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  productsTableBody.innerHTML = filtered.map(({ product, index }) => {
    const available = product.available !== false;
    const imgSrc = normalizeImagePath(product.image);
    const safeName = escapeHtml(product.name);
    const safeDesc = escapeHtml(product.description);
    const safeCode = escapeHtml(product.code || "");
    const safeCategory = escapeHtml(product.category || "—");
    const safeImage = escapeHtml(product.image || "");
    const tags = Array.isArray(product.tags) ? product.tags : String(product.tags || "").split(",").map((t) => t.trim()).filter(Boolean);
    const tagsHtml = tags.length ? `<div class="tags-row">${tags.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join("")}</div>` : "";
    const sizeList = Array.isArray(product.sizes) ? product.sizes.filter(Boolean) : [];
    const sizesHtml = `<div class="tags-row">${sizeList.length
      ? sizeList.map((s) => `<span class="tag-chip">${escapeHtml(s)}</span>`).join("")
      : `<span class="tag-chip">بلا مقاسات</span>`}</div>`;
    const sectionLabel = product.section ? `<span class="section-pill">${escapeHtml(product.section)}</span>` : "";
    const offer = effectiveOffer(product);
    const offerLabel = offer ? `<div class="offer-pill">🎁 ${escapeHtml(offer)}</div>` : "";
    const price = Number(product.price) || 0;
    const priceLabel = price > 0 ? String(price) : "تواصل للسعر";
    return `
      <tr>
        <td>
          <div class="product-cell">
            <img class="thumb" src="${escapeHtml(imgSrc)}" alt="${safeName}" onerror="this.style.opacity='.25'">
            <div>
              <strong>${safeCode ? `<span style="color:#8b5e4b">${safeCode}</span> - ` : ""}${safeName}</strong>
              <span>${safeDesc}</span>
              ${offerLabel}
              ${tagsHtml}
              ${sizesHtml}
            </div>
          </div>
        </td>
        <td>${sectionLabel}${safeCategory}</td>
        <td><strong>${escapeHtml(priceLabel)}</strong></td>
        <td><span class="status ${available ? "on" : "off"}">${available ? "متوفر" : "مخفي"}</span></td>
        <td class="path-cell" title="${safeImage}">${safeImage}</td>
        <td>
          <div class="row-actions">
            <button class="btn btn-ghost" type="button" data-action="edit" data-index="${index}">تعديل</button>
            <button class="btn btn-ghost" type="button" data-action="toggle" data-index="${index}">${available ? "إخفاء" : "إظهار"}</button>
            <button class="btn btn-danger" type="button" data-action="delete" data-index="${index}">حذف</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function resetForm() {
  productForm.reset();
  document.getElementById("productId").value = "";
  document.getElementById("offer").value = "";
  document.getElementById("available").checked = true;
  imageInput.value = "";
  formTitle.textContent = "إضافة منتج جديد";
  document.getElementById("saveProductBtn").textContent = "حفظ المنتج";
  cancelEditBtn.classList.add("hidden");
  clearPendingImage();
  showImagePreview("");
  imageHint.textContent = "اختر صورة من الجهاز. ستُرفع إلى GitHub باسم الملف الذي تكتبه هنا.";
  setFeedback(formFeedback, "");
}

function fillForm(product) {
  document.getElementById("productId").value = product.id;
  document.getElementById("code").value = product.code || "";
  document.getElementById("category").value = product.category || "";
  document.getElementById("name").value = product.name || "";
  document.getElementById("price").value = product.price ?? "";
  document.getElementById("badge").value = product.badge || "";
  document.getElementById("sizes").value = Array.isArray(product.sizes) ? product.sizes.join("، ") : product.sizes || "";
  document.getElementById("section").value = product.section || "";
  document.getElementById("tags").value = Array.isArray(product.tags) ? product.tags.join("، ") : product.tags || "";
  imageInput.value = product.image || "";
  document.getElementById("description").value = product.description || "";
  document.getElementById("offer").value = effectiveOffer(product);
  document.getElementById("available").checked = product.available !== false;
  clearPendingImage();
  showImagePreview(product.image);
  imageHint.textContent = "اختر صورة جديدة لاستبدال الصورة الحالية.";
  formTitle.textContent = "تعديل المنتج";
  document.getElementById("saveProductBtn").textContent = "تحديث المنتج";
  cancelEditBtn.classList.remove("hidden");
  formTitle.scrollIntoView({ behavior: "smooth", block: "center" });
}

function readProductForm() {
  const id = document.getElementById("productId").value.trim();
  const code = document.getElementById("code").value.trim();
  return {
    id: id || code || uid(),
    code: code,
    category: document.getElementById("category").value.trim(),
    section: document.getElementById("section").value.trim(),
    tags: document.getElementById("tags").value.split(/[،,]/).map((t) => t.trim()).filter(Boolean),
    name: document.getElementById("name").value.trim(),
    price: Number(document.getElementById("price").value),
    badge: document.getElementById("badge").value.trim(),
    sizes: document.getElementById("sizes").value.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
    image: imageInput.value.trim(),
    description: document.getElementById("description").value.trim(),
    offer: document.getElementById("offer").value.trim(),
    available: document.getElementById("available").checked,
  };
}

function validateProduct(product) {
  if (!product.name) return "اسم المنتج مطلوب.";
  if (!product.section) return "القسم مطلوب (مثال: أجهزة أو مشدات).";
  if (!Number.isFinite(product.price) || product.price < 0) return "السعر غير صالح.";
  if (!product.image && !pendingImage) return "الصورة مطلوبة: اختر صورة من الجهاز.";
  if (!product.description) return "الوصف مطلوب.";
  return "";
}

function exportProductsFile() {
  const blob = new Blob([buildProductsFileContent()], { type: "application/javascript;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "products.js";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  setFeedback(formFeedback, "تم تصدير products.js. استخدمه إذا لم تضبط النشر التلقائي.", "success");
}

async function copyProducts() {
  const content = JSON.stringify(products, null, 2);
  try {
    await navigator.clipboard.writeText(content);
    setFeedback(formFeedback, "تم نسخ بيانات المنتجات بصيغة JSON.", "success");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = content;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    setFeedback(formFeedback, "تم نسخ بيانات المنتجات.", "success");
  }
}

/* ---------------- الأحداث ---------------- */

function bindAdminFilters() {
  const search = document.getElementById("adminSearch");
  const status = document.getElementById("adminStatusFilter");
  const section = document.getElementById("adminSectionFilter");
  const category = document.getElementById("adminCategoryFilter");
  search?.addEventListener("input", () => {
    adminFilters.query = search.value;
    renderProducts();
  });
  status?.addEventListener("change", () => {
    adminFilters.status = status.value;
    renderProducts();
  });
  section?.addEventListener("change", () => {
    adminFilters.section = section.value;
    renderProducts();
  });
  category?.addEventListener("change", () => {
    adminFilters.category = category.value;
    renderProducts();
  });
  document.getElementById("adminClearFilters")?.addEventListener("click", () => {
    adminFilters.query = "";
    adminFilters.status = "all";
    adminFilters.section = "all";
    adminFilters.category = "all";
    if (search) search.value = "";
    if (status) status.value = "all";
    if (section) section.value = "all";
    if (category) category.value = "all";
    renderProducts();
  });
}

function bindTableActions() {
  productsTableBody.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const index = Number(btn.dataset.index);
    const product = products[index];
    if (!product) return;

    if (btn.dataset.action === "edit") {
      fillForm(product);
      return;
    }

    if (btn.dataset.action === "toggle") {
      product.available = product.available === false;
      saveDraft();
      renderProducts();
      setFeedback(formFeedback, `تم ${product.available ? "إظهار" : "إخفاء"} المنتج في المسودة. اضغط «نشر على GitHub» بعد الانتهاء من كل التعديلات.`, "success");
      return;
    }

    if (btn.dataset.action === "delete") {
      const ok = confirm(`هل أنت متأكد من حذف "${product.name}"؟`);
      if (!ok) return;
      const editingId = document.getElementById("productId").value;
      products.splice(index, 1);
      saveDraft();
      renderProducts();
      if (editingId === product.id) resetForm();
      setFeedback(formFeedback, "تم حذف المنتج من المسودة.", "success");
    }
  });
}

function bindImagePicker() {
  document.getElementById("pickImageBtn").addEventListener("click", () => imageFileInput.click());
  document.getElementById("removeImageBtn").addEventListener("click", removeImage);
  imageFileInput.addEventListener("change", () => handleImageFile(imageFileInput.files[0]));
}

function bindForm() {
  productForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const product = readProductForm();
    const error = validateProduct(product);
    if (error) {
      setFeedback(formFeedback, error, "error");
      return;
    }

    const saveBtn = document.getElementById("saveProductBtn");
    saveBtn.disabled = true;

    try {
      const settings = loadGhSettings();

      if (pendingImage) {
        if (isGhReady(settings)) {
          const base = slugName(product.code) || slugName(product.name) || "product";
          const fileName = uniqueImageName(base, product.id, product.image);
          setFeedback(formFeedback, "جارٍ رفع الصورة إلى GitHub...");
          product.image = await uploadPendingImage(settings, product, fileName);
          showImagePreview(product.image);
        } else {
          product.image = pendingImage.dataUrl;
          setFeedback(formFeedback, "لم تُضبط إعدادات النشر: الصورة محفوظة داخل المسودة فقط.", "error");
        }
        clearPendingImage();
        imageInput.value = product.image;
      }

      const existingIndex = products.findIndex((p) => p.id === product.id);
      if (existingIndex >= 0) {
        products[existingIndex] = product;
      } else {
        products.unshift(product);
      }

      saveDraft();
      renderProducts();
      resetForm();

      setFeedback(formFeedback, "تم حفظ المنتج في المسودة. اضغط «نشر على GitHub» بعد الانتهاء من كل التعديلات.", "success");
    } catch (publishError) {
      saveDraft();
      renderProducts();
      setFeedback(formFeedback, `تم الحفظ في المسودة، لكن النشر فشل: ${publishError.message || ""}`, "error");
    } finally {
      saveBtn.disabled = false;
    }
  });

  cancelEditBtn.addEventListener("click", resetForm);

  document.getElementById("exportBtn").addEventListener("click", exportProductsFile);
  document.getElementById("copyBtn").addEventListener("click", copyProducts);
  document.getElementById("publishBtn").addEventListener("click", publishProducts);
  document.getElementById("publishBtnForm").addEventListener("click", publishProducts);
  document.getElementById("resetBtn").addEventListener("click", () => {
    const ok = confirm("سيتم حذف المسودة المحلية واستعادة المنتجات من products.js الأصلي. هل تريد المتابعة؟");
    if (!ok) return;
    clearDraft();
    products = loadProducts();
    resetForm();
    renderProducts();
    markStale(true);
    setFeedback(formFeedback, "تمت استعادة المنتجات من الملف الأصلي.", "success");
  });
}

function bindGhSettings() {
  document.getElementById("githubForm").addEventListener("submit", (event) => {
    event.preventDefault();
    saveGhSettings(readGhForm());
    setFeedback(ghFeedback, "تم حفظ إعدادات النشر على هذا المتصفح.", "success");
    updatePublishBanner();
  });
  document.getElementById("ghTestBtn").addEventListener("click", testGhConnection);
}

/* ---------------- الطلبات والإيرادات ---------------- */

const API_SETTINGS_KEY = "corset_api_settings_v1";
const ORDER_STATUS_LABELS = { pending: "بالطريق", delivered: "تم الاستلام", cancelled: "ملغى" };

function readApiSettings() {
  try {
    return JSON.parse(sessionStorage.getItem(API_SETTINGS_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveApiSettings(settings) {
  sessionStorage.setItem(API_SETTINGS_KEY, JSON.stringify(settings));
}

async function adminApi(path, options = {}) {
  const { base, token } = readApiSettings();
  if (!base || !token) throw new Error("أضف رابط الخادم ومفتاح الإدارة أولاً.");
  const response = await fetch(`${String(base).replace(/\/+$/, "")}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "تعذر الاتصال بالخادم.");
  return data;
}

function orderMoney(value) {
  return `${Number(value || 0).toLocaleString("en-US")} ل.س`;
}

function renderOrderRows(orders) {
  const body = document.getElementById("ordersTableBody");
  const empty = document.getElementById("ordersEmpty");
  if (!body || !empty) return;

  if (!Array.isArray(orders) || !orders.length) {
    body.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  body.innerHTML = orders
    .map((order) => {
      const items = order.items
        .map((item) => `${escapeHtml(item.name)}${item.size ? ` (${escapeHtml(item.size)})` : ""} × ${item.qty}`)
        .join("<br>");
      const actions =
        order.status === "pending"
          ? `<div class="row-actions">
               <button class="btn btn-primary btn-sm" type="button" data-order-action="delivered" data-order-id="${order.id}">تم الاستلام</button>
               <button class="btn btn-danger btn-sm" type="button" data-order-action="cancelled" data-order-id="${order.id}" data-order-number="${escapeHtml(order.number)}">إلغاء</button>
             </div>`
          : `<span class="hint">${order.status === "delivered" ? "مؤكد ومحسوب" : "ملغى"}</span>`;
      const cancelNote =
        order.status === "cancelled" && order.cancelReason
          ? `<span class="hint">${order.cancelReason === "customer" ? "من عند الزبون" : "ليس من عند الزبون"}${
              order.cancelFee
                ? ` — رسوم: ${orderMoney(order.cancelFee)}${order.cancelDebt ? ` (دين: ${orderMoney(order.cancelDebt)})` : ""}`
                : ""
            }</span>`
          : "";
      return `
        <tr>
          <td><strong>${escapeHtml(order.number)}</strong></td>
          <td>
            <strong>${escapeHtml(order.customerName)}</strong>
            <span class="order-phone" dir="ltr">${escapeHtml(order.phone)}</span>
            ${order.address ? `<span class="order-address">${escapeHtml(order.address)}</span>` : ""}
            ${order.customerDebt > 0 ? `<span class="order-phone debt-hint">عليه دين: ${orderMoney(order.customerDebt)}</span>` : ""}
          </td>
          <td class="order-items-cell">${items}</td>
          <td><strong>${orderMoney(order.total)}</strong></td>
          <td class="order-date">${new Date(order.createdAt).toLocaleDateString("ar-EG")}</td>
          <td><div class="order-status-cell"><span class="status order-status ${order.status}">${ORDER_STATUS_LABELS[order.status] || order.status}</span>${cancelNote}</div></td>
          <td>${actions}</td>
        </tr>
      `;
    })
    .join("");
}

function renderDebts(debts) {
  const body = document.getElementById("debtsTableBody");
  const empty = document.getElementById("debtsEmpty");
  if (!body || !empty) return;
  if (!Array.isArray(debts) || !debts.length) {
    body.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  body.innerHTML = debts
    .map(
      (item) => `
        <tr>
          <td><strong>${escapeHtml(item.name)}</strong></td>
          <td dir="ltr">${escapeHtml(item.phone)}</td>
          <td>${orderMoney(item.wallet)}</td>
          <td><strong>${orderMoney(item.debt)}</strong></td>
        </tr>
      `,
    )
    .join("");
}

function renderOrderStats(stats) {
  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  if (!stats) return;
  set("statRevenue", orderMoney(stats.revenue));
  set("statPending", String(stats.pending));
  set("statDelivered", String(stats.delivered));
  set("statCancelled", String(stats.cancelled));
}

async function loadOrders() {
  const feedback = document.getElementById("apiFeedback");
  const { base, token } = readApiSettings();
  if (!base || !token) {
    renderOrderRows([]);
    setFeedback(feedback, "أضف رابط الخادم ومفتاح الإدارة لعرض الطلبات.");
    return;
  }
  try {
    const [ordersData, statsData, debtsData] = await Promise.all([
      adminApi("/api/admin/orders"),
      adminApi("/api/admin/stats"),
      adminApi("/api/admin/debts"),
    ]);
    renderOrderRows(ordersData.orders);
    renderOrderStats(statsData);
    renderDebts(debtsData.debts);
    setFeedback(feedback, "");
  } catch (error) {
    renderOrderRows([]);
    setFeedback(feedback, error.message, "error");
  }
}

const CANCEL_FEE_KEY = "corset_cancel_fee_v1";
let pendingCancelId = null;

function toggleCancelFee() {
  const reason = document.getElementById("cancelReason")?.value;
  document.getElementById("cancelFeeField")?.classList.toggle("hidden", reason !== "customer");
}

function openCancelDialog(id, number) {
  const dialog = document.getElementById("cancelDialog");
  if (!dialog) return;
  pendingCancelId = id;
  const label = document.getElementById("cancelOrderNumber");
  if (label) label.textContent = number || `#${1000 + id}`;
  const reason = document.getElementById("cancelReason");
  if (reason) reason.value = "store";
  const fee = document.getElementById("cancelFee");
  if (fee) fee.value = localStorage.getItem(CANCEL_FEE_KEY) || "0";
  toggleCancelFee();
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closeCancelDialog() {
  const dialog = document.getElementById("cancelDialog");
  pendingCancelId = null;
  if (!dialog) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

async function confirmCancel(event) {
  event.preventDefault();
  if (!pendingCancelId) return;
  const reason = document.getElementById("cancelReason")?.value || "store";
  const feeInput = document.getElementById("cancelFee");
  const fee = reason === "customer" ? Math.max(0, Math.round(Number(feeInput?.value) || 0)) : 0;
  const button = document.getElementById("cancelConfirmBtn");
  if (button) button.disabled = true;
  try {
    await adminApi(`/api/admin/orders/${pendingCancelId}/status`, {
      method: "POST",
      body: JSON.stringify({ status: "cancelled", reason, fee }),
    });
    if (reason === "customer" && fee > 0) {
      try {
        localStorage.setItem(CANCEL_FEE_KEY, String(fee));
      } catch {
        /* تجاهل */
      }
    }
    showToast("تم إلغاء الطلب. عاد خصم المحفظة إن وُجد.", "success");
    closeCancelDialog();
    await loadOrders();
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    if (button) button.disabled = false;
  }
}

async function changeOrderStatus(id, status) {
  if (!window.confirm("تأكيد استلام الطلب؟ سيظهر في حساب المشتري ويُحسب في الإيرادات، ولا يعود خصم المحفظة.")) return;
  try {
    await adminApi(`/api/admin/orders/${id}/status`, { method: "POST", body: JSON.stringify({ status }) });
    showToast("تم تأكيد استلام الطلب.", "success");
    await loadOrders();
  } catch (error) {
    showToast(error.message, "error");
  }
}

function bindOrders() {
  const form = document.getElementById("apiForm");
  if (!form) return;

  const settings = readApiSettings();
  document.getElementById("apiBase").value = settings.base || DEFAULT_API_BASE;
  document.getElementById("apiToken").value = settings.token || "";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const base = document.getElementById("apiBase").value.trim();
    const token = document.getElementById("apiToken").value.trim();
    if (!base || !token) {
      setFeedback(document.getElementById("apiFeedback"), "املأ الحقلين.", "error");
      return;
    }
    saveApiSettings({ base, token });
    setFeedback(document.getElementById("apiFeedback"), "جارٍ الاتصال…");
    await loadOrders();
  });

  document.getElementById("ordersRefreshBtn").addEventListener("click", loadOrders);

  document.getElementById("ordersTableBody").addEventListener("click", (event) => {
    const button = event.target.closest("[data-order-action]");
    if (!button) return;
    const id = Number(button.dataset.orderId);
    if (button.dataset.orderAction === "cancelled") {
      openCancelDialog(id, button.dataset.orderNumber);
      return;
    }
    changeOrderStatus(id, button.dataset.orderAction);
  });

  document.getElementById("cancelForm")?.addEventListener("submit", confirmCancel);
  document.getElementById("cancelDialogClose")?.addEventListener("click", closeCancelDialog);
  document.getElementById("cancelReason")?.addEventListener("change", toggleCancelFee);
  document.getElementById("cancelDialog")?.addEventListener("close", () => {
    pendingCancelId = null;
  });
}

/* ---------------- الزيارات والإعلانات ---------------- */

const AD_LABELS = {
  "rail-left-160x600": "شريط جانبي 160×600 (يسار)",
  "rail-right-160x600": "شريط جانبي 160×600 (يمين)",
  "banner-300x250": "بانر 300×250 أسفل المنتجات",
  "wide-728x90": "بانر عريض 728×90 فوق الفوتر",
  "product-native": "نيتف صفحة المنتج",
  "order-native": "نيتف رسالة تأكيد الطلب",
};
const EVENT_LABELS = { visit: "زيارة", ad_view: "شاهد إعلان", ad_click: "ضغط على إعلان" };

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" });
}

function setStatText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

function renderAnalytics(data) {
  const totals = data?.totals || {};
  setStatText("statVisitsToday", Number(totals.visitsToday || 0).toLocaleString("en-US"));
  setStatText("statVisitsTotal", Number(totals.visits || 0).toLocaleString("en-US"));
  setStatText("statVisitors", Number(totals.visitors || 0).toLocaleString("en-US"));
  setStatText("statAdViews", Number(totals.adViews || 0).toLocaleString("en-US"));
  setStatText("statAdClicks", Number(totals.adClicks || 0).toLocaleString("en-US"));

  const usersBody = document.getElementById("analyticsUsersBody");
  const usersEmpty = document.getElementById("analyticsUsersEmpty");
  const users = Array.isArray(data?.users) ? data.users : [];
  if (usersBody && usersEmpty) {
    if (!users.length) {
      usersBody.innerHTML = "";
      usersEmpty.classList.remove("hidden");
    } else {
      usersEmpty.classList.add("hidden");
      usersBody.innerHTML = users
        .map(
          (u) => `
        <tr>
          <td><strong>${escapeHtml(u.name)}</strong></td>
          <td dir="ltr">${escapeHtml(u.phone || "—")}</td>
          <td>${Number(u.visits || 0)}</td>
          <td>${Number(u.adViews || 0)}</td>
          <td>${Number(u.adClicks || 0)}</td>
          <td class="order-date">${escapeHtml(formatDateTime(u.lastSeen))}</td>
        </tr>`,
        )
        .join("");
    }
  }

  const adsBody = document.getElementById("analyticsAdsBody");
  const adsEmpty = document.getElementById("analyticsAdsEmpty");
  const ads = Array.isArray(data?.ads) ? data.ads : [];
  if (adsBody && adsEmpty) {
    if (!ads.length) {
      adsBody.innerHTML = "";
      adsEmpty.classList.remove("hidden");
    } else {
      adsEmpty.classList.add("hidden");
      adsBody.innerHTML = ads
        .map(
          (a) => `
        <tr>
          <td>${escapeHtml(AD_LABELS[a.adId] || a.adId)}</td>
          <td>${Number(a.views || 0)}</td>
          <td>${Number(a.clicks || 0)}</td>
        </tr>`,
        )
        .join("");
    }
  }

  const recentBody = document.getElementById("analyticsRecentBody");
  const recentEmpty = document.getElementById("analyticsRecentEmpty");
  const recent = Array.isArray(data?.recent) ? data.recent : [];
  if (recentBody && recentEmpty) {
    if (!recent.length) {
      recentBody.innerHTML = "";
      recentEmpty.classList.remove("hidden");
    } else {
      recentEmpty.classList.add("hidden");
      recentBody.innerHTML = recent
        .map(
          (r) => `
        <tr>
          <td class="order-date">${escapeHtml(formatDateTime(r.at))}</td>
          <td>${r.name ? `<strong>${escapeHtml(r.name)}</strong>` : "<span class=\"hint\">زائر</span>"}</td>
          <td>${escapeHtml(EVENT_LABELS[r.type] || r.type)}</td>
          <td dir="ltr">${escapeHtml(r.path || "—")}</td>
          <td>${escapeHtml(AD_LABELS[r.adId] || r.adId || "—")}</td>
        </tr>`,
        )
        .join("");
    }
  }
}

async function loadAnalytics() {
  const feedback = document.getElementById("analyticsFeedback");
  const { base, token } = readApiSettings();
  if (!base || !token) {
    setFeedback(feedback, "سجّل الدخول لعرض زيارات الموقع.");
    return;
  }
  try {
    const data = await adminApi("/api/admin/analytics");
    renderAnalytics(data);
    setFeedback(feedback, "");
  } catch (error) {
    setFeedback(feedback, error.message || "تعذر تحميل الزيارات.", "error");
  }
}

function bindAnalytics() {
  document.getElementById("analyticsRefreshBtn")?.addEventListener("click", loadAnalytics);
}

function bindAuth() {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const token = passwordInput.value.trim();
    if (!token) return;
    setFeedback(loginFeedback, "جارٍ التحقق من الخادم...", "");
    try {
      const response = await fetch(`${DEFAULT_API_BASE}/api/admin/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        setFeedback(loginFeedback, "مفتاح الإدارة غير صحيح.", "error");
        return;
      }
      sessionStorage.setItem(AUTH_SESSION_KEY, "1");
      saveApiSettings({ base: DEFAULT_API_BASE, token });
      passwordInput.value = "";
      setFeedback(loginFeedback, "", "");
      showApp();
    } catch {
      setFeedback(loginFeedback, "تعذر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.", "error");
    }
  });

  document.getElementById("logoutBtn").addEventListener("click", () => {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem("corset_api_settings_v1");
    sessionStorage.removeItem(GH_SETTINGS_KEY);
    adminApp.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    setFeedback(loginFeedback, "تم تسجيل الخروج.", "success");
  });
}

function showApp() {
  loginScreen.classList.add("hidden");
  adminApp.classList.remove("hidden");
  products = loadProducts();
  renderProducts();
  fillGhForm();
  updatePublishBanner();
  loadOrders();
  loadAnalytics();
}

function init() {
  bindAuth();
  bindForm();
  bindTableActions();
  bindAdminFilters();
  bindImagePicker();
  bindGhSettings();
  bindOrders();
  bindAnalytics();

  if (sessionStorage.getItem(AUTH_SESSION_KEY) === "1" && readApiSettings().token) {
    showApp();
  }
}

init();
