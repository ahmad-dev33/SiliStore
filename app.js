/**
 * إعدادات المتجر — عدّل هذه القيم قبل النشر
 */
const STORE = {
  name: "Sili Store",
  // رقم واتساب بصيغة دولية بدون + أو 00. مثال: 9639XXXXXXXX
  whatsappNumber: "963991189602",
  // الرقم المعروض للزوار (يمكنك تغييره بالشكل الذي تفضله)
  whatsappDisplay: "0991189602",
  // لاستقبال الطلبات عبر الموقع، أنشئ نموذجاً مجاناً على https://formspree.io
  // ثم ضع رابط النموذج هنا. مثال: "https://formspree.io/f/xxxxxx"
  formEndpoint: "https://formspree.io/f/xwloadyv",
  currency: "ل.س",
  // العرض الحالي: هدية مجانية مع كل مشد
  freeGift: {
    name: "ديرما رول",
    label: "🎁 ديرما رول مجاناً",
    message: "🎁 العرض: ديرما رول مجاناً مع المشد",
  },
};

/**
 * المنتجات تُحمّل من products.js (المصدر الأساسي للمتجر).
 * لتعديل المنتجات استخدم لوحة التحكم: /admin
 */
const PRODUCTS = (Array.isArray(window.STORE_PRODUCTS) ? window.STORE_PRODUCTS : [])
  .filter((p) => p && p.available !== false);

const productsGrid = document.getElementById("productsGrid");
const productSelect = document.getElementById("productSelect");
const orderForm = document.getElementById("orderForm");
const formFeedback = document.getElementById("formFeedback");
const siteSubmitBtn = document.getElementById("siteSubmit");
const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");
const categoryFilters = document.getElementById("categoryFilters");
let activeCategory = "all";

function formatPrice(price) {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return `<span class="price-contact">تواصل للسعر</span>`;
  return `${num} <small>${STORE.currency}</small>`;
}

function priceText(price) {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return "تواصل للسعر";
  return `${num} ${STORE.currency}`;
}

function getWhatsAppUrl(message) {
  const text = encodeURIComponent(message);
  return `https://wa.me/${STORE.whatsappNumber}?text=${text}`;
}

function buildOrderMessage(data) {
  const lines = [
    `مرحباً، أرغب في طلب من متجر ${STORE.name}:`,
    "",
    `الاسم: ${data.name}`,
    `رقم الجوال: ${data.phone}`,
    `المنتج: ${data.product}`,
    `المقاس: ${data.size}`,
    `المدينة/العنوان: ${data.address || "غير محدد"}`,
    `الموقع: ${data.location || "غير محدد"}`,
    `ملاحظات: ${data.notes || "لا يوجد"}`,
  ];
  if (data.hasGift) lines.push(STORE.freeGift.message);
  return lines.join("\n");
}

/**
 * هل ينطبق عرض الديرما رول المجاني على هذا المنتج؟
 * العرض ساري على المشدات، ولا يشمل الأجهزة (مثل جهاز الهايفو).
 */
function isGiftEligible(product) {
  if (!product || product.available === false || product.freeGift === false) return false;
  const label = `${product.section || ""} ${product.category || ""}`;
  return !/اجهزة|أجهزة|جهاز/.test(label);
}

function hasGiftFor(productId) {
  return isGiftEligible(PRODUCTS.find((p) => p.id === productId));
}

function getSelectedProduct() {
  return PRODUCTS.find((p) => p.id === productSelect.value) || PRODUCTS[0];
}

function setFeedback(message, type = "") {
  formFeedback.textContent = message;
  formFeedback.className = `form-feedback ${type}`.trim();
}

function sectionOf(product) {
  return product.section || "مشدات";
}

function getCategories() {
  const fromData = Array.isArray(window.STORE_SECTIONS) ? window.STORE_SECTIONS : [];
  const used = PRODUCTS.map(sectionOf).filter(Boolean);
  const list = [...fromData];
  used.forEach((s) => {
    if (!list.includes(s)) list.push(s);
  });
  return ["all", ...list];
}

function renderCategoryFilters() {
  if (!categoryFilters) return;
  const categories = getCategories();
  categoryFilters.innerHTML = categories.map((cat) => {
    const label = cat === "all" ? "الكل" : cat;
    const active = cat === activeCategory ? "active" : "";
    return `<button type="button" class="filter-btn ${active}" data-category="${escapeAttr(cat)}">${escapeHtml(label)}</button>`;
  }).join("");

  categoryFilters.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.dataset.category || "all";
      renderCategoryFilters();
      renderProducts();
    });
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function renderProducts() {
  const visible = activeCategory === "all" ? PRODUCTS : PRODUCTS.filter((p) => sectionOf(p) === activeCategory);
  if (!visible.length) {
    productsGrid.innerHTML = '<p class="grid-empty">لا توجد منتجات في هذا القسم حالياً.</p>';
    return;
  }
  productsGrid.innerHTML = visible.map((product) => {
    const code = product.code ? `<span class="product-code">${escapeHtml(product.code)}</span>` : "";
    const badge = product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : "";
    const tags = (Array.isArray(product.tags) ? product.tags : String(product.tags || "").split(/[،,]/))
      .map((t) => String(t).trim())
      .filter(Boolean)
      .map((t) => `<span class="product-tag">${escapeHtml(t)}</span>`)
      .join("");
    const gift = isGiftEligible(product)
      ? `<div class="product-gift"><span aria-hidden="true">🎁</span> معه ${escapeHtml(STORE.freeGift.name)} مجاناً</div>`
      : "";
    const inquiryMessage = `مرحباً، أرغب بالاستفسار عن ${product.code ? product.code + " - " : ""}${product.name} (${priceText(product.price)})${isGiftEligible(product) ? " + هدية " + STORE.freeGift.name + " مجاناً" : ""}`;
    return `
    <article class="product-card" data-product-id="${escapeAttr(product.id)}">
      <div class="product-media" role="button" tabindex="0" title="اضغطي لإضافة المنتج إلى السلة">
        <img src="${escapeAttr(product.image)}" alt="${escapeAttr(product.name)}" loading="lazy">
        ${badge}
      </div>
      <div class="product-body">
        <div class="product-title-row">
          ${code}
          <h3>${escapeHtml(product.name)}</h3>
        </div>
        <p>${escapeHtml(product.description)}</p>
        ${tags ? `<div class="product-tags">${tags}</div>` : ""}
        ${gift}
        <div class="product-meta">
          <div class="price">${formatPrice(product.price)}</div>
        </div>
        <div class="product-actions">
          <button class="btn btn-primary btn-sm add-to-cart" data-product-id="${escapeAttr(product.id)}">أضيفي للسلة</button>
          <a class="btn btn-ghost btn-sm" href="${getWhatsAppUrl(inquiryMessage)}" target="_blank" rel="noopener">استفسار</a>
        </div>
      </div>
    </article>
  `;
  }).join("");

  document.querySelectorAll(".add-to-cart").forEach((button) => {
    button.addEventListener("click", () => {
      if (window.SiliCart) window.SiliCart.add(button.dataset.productId);
    });
  });

  // الضغط على صورة المنتج أو اسمه يضيفه للسلة ويكمل بياناته.
  document.querySelectorAll(".product-card").forEach((card) => {
    const add = () => window.SiliCart && window.SiliCart.add(card.dataset.productId);
    card.querySelector(".product-media")?.addEventListener("click", add);
    card.querySelector(".product-title-row h3")?.addEventListener("click", add);
    card.querySelector(".product-media")?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        add();
      }
    });
  });
}

function renderProductSelect() {
  productSelect.innerHTML = [
    '<option value="">اختاري المنتج</option>',
    ...PRODUCTS.map((p) => {
      const code = p.code ? `${p.code} - ` : "";
      return `<option value="${escapeAttr(p.id)}">${escapeHtml(code + p.name)} — ${escapeHtml(priceText(p.price))}</option>`;
    }),
  ].join("");
}

function readForm() {
  const formData = new FormData(orderForm);
  const product = PRODUCTS.find((p) => p.id === formData.get("product"));
  const productLabel = product
    ? `${product.code ? product.code + " - " : ""}${product.name} (${priceText(product.price)})`
    : "";
  return {
    name: String(formData.get("name") || "").trim(),
    phone: String(formData.get("phone") || "").trim(),
    productId: String(formData.get("product") || "").trim(),
    product: productLabel,
    size: String(formData.get("size") || "").trim(),
    address: String(formData.get("address") || "").trim(),
    location: String(formData.get("location") || document.getElementById("location")?.value || "").trim(),
    notes: String(formData.get("notes") || "").trim(),
    hasGift: hasGiftFor(String(formData.get("product") || "").trim()),
  };
}

function validateForm(data) {
  if (!data.name) return "يرجى كتابة الاسم.";
  if (!data.phone) return "يرجى كتابة رقم الجوال.";
  if (!data.productId) return "يرجى اختيار المنتج.";
  if (!data.size) return "يرجى اختيار المقاس.";
  return "";
}

function setupWhatsAppLinks() {
  const defaultMessage = `مرحباً، أرغب بالاستفسار عن المشدات الطبية والتجميلية من ${STORE.name}.`;
  const url = getWhatsAppUrl(defaultMessage);
  const float = document.getElementById("whatsappFloat");
  const footerWhatsapp = document.getElementById("footerWhatsapp");
  const footerPhone = document.getElementById("footerPhone");
  const offerWhatsapp = document.getElementById("offerWhatsapp");
  float.href = url;
  footerWhatsapp.href = url;
  footerPhone.href = `tel:+${STORE.whatsappNumber}`;
  if (offerWhatsapp) {
    offerWhatsapp.href = getWhatsAppUrl(
      `مرحباً، أرغب بمعرفة تفاصيل عرض ${STORE.freeGift.name} المجاني مع المشدات من ${STORE.name}.`
    );
  }
  document.getElementById("whatsappDisplay").textContent = STORE.whatsappDisplay;
}

function setupMenu() {
  menuToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });

  document.addEventListener("click", (event) => {
    if (!navLinks.classList.contains("open")) return;
    if (navLinks.contains(event.target) || menuToggle.contains(event.target)) return;
    navLinks.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
}

async function submitToSite(data) {
  if (!STORE.formEndpoint) {
    setFeedback("استقبال الطلبات عبر الموقع غير مفعّل حالياً. أضف رابط Formspree في app.js أو استخدم واتساب.", "error");
    return;
  }

  siteSubmitBtn.disabled = true;
  siteSubmitBtn.textContent = "جارٍ الإرسال...";
  setFeedback("جارٍ إرسال الطلب...", "");

  try {
    const response = await fetch(STORE.formEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        name: data.name,
        phone: data.phone,
        product: data.product,
        size: data.size,
        address: data.address,
        location: data.location,
        notes: data.notes,
        gift: data.hasGift ? `${STORE.freeGift.name} مجاناً` : "",
        source: window.location.href,
      }),
    });

    if (!response.ok) throw new Error("Request failed");

    window.SiliAccount?.rememberContact(data);
    orderForm.reset();
    setFeedback("تم إرسال طلبك بنجاح عبر الموقع. سنتواصل معك قريباً.", "success");
  } catch {
    setFeedback("تعذر إرسال الطلب عبر الموقع حالياً. يمكنك إرساله عبر واتساب.", "error");
  } finally {
    siteSubmitBtn.disabled = false;
    siteSubmitBtn.textContent = "إرسال عبر الموقع";
  }
}

function applyAccountProfile(profile) {
  if (!profile) return;
  const nameInput = document.getElementById("name");
  const phoneInput = document.getElementById("phone");
  const addressInput = document.getElementById("address");
  if (profile.name && nameInput && !nameInput.value) nameInput.value = profile.name;
  if (profile.phone && phoneInput && !phoneInput.value) phoneInput.value = profile.phone;
  if (profile.address && addressInput && !addressInput.value) addressInput.value = profile.address;
}

function setupAccountPrefill() {
  window.addEventListener("sili-account-change", (event) => applyAccountProfile(event.detail));
  if (window.SiliAccount && window.SiliAccount.profile) applyAccountProfile(window.SiliAccount.profile);
}

function setupForm() {
  const locateBtn = document.getElementById("locateBtn");
  const locationInput = document.getElementById("location");
  const locationStatus = document.getElementById("locationStatus");
  const formOffer = document.getElementById("formOffer");

  const updateGiftNote = () => {
    if (!formOffer) return;
    const eligible = productSelect.value ? hasGiftFor(productSelect.value) : true;
    const title = formOffer.querySelector("strong");
    const note = formOffer.querySelector("span");
    formOffer.classList.toggle("is-inactive", !eligible);
    if (title) {
      title.textContent = eligible
        ? `🎁 هدية مع طلبك: ${STORE.freeGift.name} مجاناً`
        : "العرض لا يشمل هذا المنتج";
    }
    if (note) {
      note.textContent = eligible
        ? "تُضاف تلقائياً مع أي مشد — بدون أي رسوم إضافية."
        : "الديرما رول المجانية تُضاف مع المشدات فقط.";
    }
  };
  productSelect?.addEventListener("change", updateGiftNote);
  updateGiftNote();

  locateBtn?.addEventListener("click", () => {
    if (!navigator.geolocation) {
      if (locationStatus) locationStatus.textContent = "المتصفح لا يدعم تحديد الموقع. يمكنك لصق رابط الخريطة يدوياً.";
      locationInput?.removeAttribute("readonly");
      return;
    }
    locateBtn.disabled = true;
    locateBtn.textContent = "جارٍ التحديد...";
    if (locationStatus) locationStatus.textContent = "جارٍ الحصول على موقعك...";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const url = `https://maps.google.com/?q=${latitude},${longitude}`;
        if (locationInput) {
          locationInput.value = url;
          locationInput.readOnly = false;
        }
        if (locationStatus) locationStatus.textContent = "تم تحديد موقعك وإضافته للطلب.";
        locateBtn.disabled = false;
        locateBtn.textContent = "تحديث الموقع";
      },
      () => {
        if (locationStatus) locationStatus.textContent = "تعذر تحديد الموقع. تأكد من السماح بالموقع أو الصق رابط الخريطة يدوياً.";
        if (locationInput) locationInput.readOnly = false;
        locateBtn.disabled = false;
        locateBtn.textContent = "تحديد موقعي";
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  orderForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = readForm();
    const error = validateForm(data);
    if (error) {
      setFeedback(error, "error");
      return;
    }
    const message = buildOrderMessage(data);
    window.SiliAccount?.rememberContact(data);
    window.open(getWhatsAppUrl(message), "_blank", "noopener");
    setFeedback("تم فتح واتساب مع تفاصيل طلبك. راجعي الرسالة ثم اضغطي إرسال.", "success");
  });

  siteSubmitBtn.addEventListener("click", async () => {
    const data = readForm();
    const error = validateForm(data);
    if (error) {
      setFeedback(error, "error");
      return;
    }
    await submitToSite(data);
  });
}

function hidePreloader() {
  const preloader = document.getElementById("preloader");
  if (!preloader) return;
  const hide = () => preloader.classList.add("hidden");
  const fallback = setTimeout(hide, 4000);
  Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    new Promise((resolve) => {
      if (document.readyState === "complete") resolve();
      else window.addEventListener("load", resolve, { once: true });
    }),
  ]).then(() => {
    clearTimeout(fallback);
    setTimeout(hide, 150);
  });
}

function init() {
  hidePreloader();
  document.getElementById("year").textContent = String(new Date().getFullYear());
  renderCategoryFilters();
  renderProducts();
  renderProductSelect();
  setupWhatsAppLinks();
  setupMenu();
  setupForm();
  setupAccountPrefill();
}

init();
