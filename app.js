/**
 * إعدادات المتجر — عدّل هذه القيم قبل النشر
 */
const STORE = {
  name: "Sili Store",
  // رقم واتساب بصيغة دولية بدون + أو 00. مثال: 9639XXXXXXXX
  // يُستعمل لرابط wa.me فقط، ولا يُعرض نصاً في أي مكان في الموقع.
  whatsappNumber: "963991189602",
  // بريد الطلب يُرسل من الخادم (worker) إلى بريد المتجر عبر Brevo.
  // لا يوجد أي مفتاح أو رابط بريد في ملفات الموقع.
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
const productSearch = document.getElementById("productSearch");
const productSearchClear = document.getElementById("productSearchClear");
const productSearchStatus = document.getElementById("productSearchStatus");
let searchQuery = "";
const checkoutView = document.getElementById("checkoutView");
const checkoutBack = document.getElementById("checkoutBack");
let activeCategory = "all";

/**
 * نموذج الطلب في مستوى ثانٍ: لا يظهر إلا بعد اختيار منتج،
 * ويعود الزائر إلى المنتجات من زر الرجوع أو زر Escape.
 */
function openCheckout() {
  if (!checkoutView) return;
  document.getElementById("orderForm")?.classList.remove("is-sent");
  checkoutView.classList.remove("hidden");
  document.body.classList.add("checkout-open");
  checkoutView.scrollTop = 0;
  window.dispatchEvent(new Event("sili-checkout-open"));
}

function closeCheckout() {
  if (!checkoutView) return;
  checkoutView.classList.add("hidden");
  document.body.classList.remove("checkout-open");
  const products = document.getElementById("products");
  if (products) products.scrollIntoView({ behavior: "smooth", block: "start" });
}

checkoutBack?.addEventListener("click", closeCheckout);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && checkoutView && !checkoutView.classList.contains("hidden")) closeCheckout();
});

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

/* محفظة شام كاش الخاصة بالمتجر — رقم ثابت يُنسخ للعميل. */
const SHAM_WALLET = "239f936f33074d52810ebbe250cf6d15";

function paymentLabel(value) {
  return value === "shamcash" ? "شام كاش (تحويل إلى المحفظة)" : "الدفع عند الاستلام";
}

function successPaymentNote(value) {
  return value === "shamcash"
    ? `حوّلي المبلغ إلى محفظة شام كاش ${SHAM_WALLET} وأرسلي صورة الإشعار على واتساب.`
    : "الدفع عند التسليم.";
}

/** يبدّل بين الدفع عند الاستلام وشام كاش، ويجهّز زر نسخ رقم المحفظة. */
function setupPayment() {
  const panel = document.getElementById("shamPanel");
  const radios = document.querySelectorAll('input[name="payment"]');
  if (!panel || !radios.length) return;

  const sync = () => {
    const chosen = document.querySelector('input[name="payment"]:checked');
    panel.classList.toggle("hidden", !chosen || chosen.value !== "shamcash");
  };
  radios.forEach((radio) => radio.addEventListener("change", sync));
  orderForm?.addEventListener("reset", () => setTimeout(sync, 0));
  sync();

  document.getElementById("copyWallet")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    let copied = false;
    try {
      await navigator.clipboard.writeText(SHAM_WALLET);
      copied = true;
    } catch (error) {
      const helper = document.createElement("textarea");
      helper.value = SHAM_WALLET;
      document.body.appendChild(helper);
      helper.select();
      copied = document.execCommand("copy");
      helper.remove();
    }
    button.textContent = copied ? "تم النسخ" : "انسخي الرقم يدوياً";
    setTimeout(() => {
      button.textContent = "نسخ رقم المحفظة";
    }, 2000);
  });
}

setupPayment();

function buildOrderMessage(data) {
  const lines = [
    `مرحباً، أرغب في طلب من متجر ${STORE.name}:`,
    "",
    ...(data.order ? [`رقم الطلب: ${data.order}`] : []),
    `الاسم: ${data.name}`,
    `رقم الجوال: ${data.phone}`,
    `المنتج: ${data.product}`,
    `المقاس: ${data.size}`,
    `المدينة/العنوان: ${data.address || "غير محدد"}`,
    `الموقع: ${data.location || "غير محدد"}`,
    `ملاحظات: ${data.notes || "لا يوجد"}`,
    `طريقة الدفع: ${paymentLabel(data.payment)}`,
  ];
  if (data.discount) {
    lines.push(`خصم المحفظة: ${data.discount} ${STORE.currency}`);
    lines.push(`المطلوب بعد الخصم: ${data.total} ${STORE.currency}`);
  }
  if (data.offer) lines.push(`🎁 العرض: ${data.offer}`);
  else if (data.hasGift) lines.push(STORE.freeGift.message);
  return lines.join("\n");
}

/**
 * عرض المنتج: يُحدَّد من حقل offer في لوحة التحكم.
 * إن لم يوجد الحقل (منتجات قديمة) يبقى عرض الديرما رول على المشدات فقط بلا أجهزة.
 * النص الفارغ يعني لا يوجد عرض على المنتج.
 */
function productOffer(product) {
  if (!product || product.available === false) return "";
  if (typeof product.offer === "string") return product.offer.trim();
  if (product.freeGift === false) return "";
  const label = `${product.section || ""} ${product.category || ""}`;
  if (/اجهزة|أجهزة|جهاز/.test(label)) return "";
  return `${STORE.freeGift.name} مجاناً`;
}

function hasGiftFor(productId) {
  return Boolean(productOffer(PRODUCTS.find((p) => p.id === productId)));
}

function getSelectedProduct() {
  return PRODUCTS.find((p) => p.id === productSelect.value) || PRODUCTS[0];
}

function setFeedback(message, type = "") {
  formFeedback.textContent = message;
  formFeedback.className = `form-feedback ${type}`.trim();
}

function sectionOf(product) {
  return product.section || product.category || "مشدات";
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

/* رابط صفحة المنتج الثابتة: /p/<slug>/ — نفس قاعدة المولد في صفحات p */
function productPageSlug(product) {
  return String(product.code || product.id || "")
    .trim()
    .toLowerCase()
    .replace(/\+/g, "-plus")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/* بطاقة منتج مدمجة: صورة، اسم، سعر، زر طلب، ورابط التفاصيل. */
function productCardHtml(product) {
  const code = product.code ? `<span class="product-code">${escapeHtml(product.code)}</span>` : "";
  const badge = product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : "";
  const offer = productOffer(product);
  const gift = offer
    ? `<div class="product-gift"><span aria-hidden="true">🎁</span> ${escapeHtml(offer)}</div>`
    : "";
  return `
    <article class="product-card" data-product-id="${escapeAttr(product.id)}">
      <div class="product-media" role="button" tabindex="0" aria-label="اطلبي ${escapeAttr(product.name)}">
        <img src="${escapeAttr(product.image)}" alt="${escapeAttr(product.name)}" loading="lazy" decoding="async" width="400" height="400">
        ${badge}
      </div>
      <div class="product-body">
        <div class="product-title-row">
          ${code}
          <h3>${escapeHtml(product.name)}</h3>
        </div>
        ${gift}
        <div class="product-meta">
          <div class="price">${formatPrice(product.price)}</div>
        </div>
        <div class="product-actions">
          <button class="btn btn-primary btn-sm choose-product" data-product-id="${escapeAttr(product.id)}" type="button">اطلبي الآن</button>
          <a class="product-details-link" href="/p/${productPageSlug(product)}/">التفاصيل</a>
        </div>
      </div>
    </article>
  `;
}

function bindProductCards() {
  document.querySelectorAll(".choose-product").forEach((button) => {
    button.addEventListener("click", () => chooseProduct(button.dataset.productId));
  });

  // الضغط على صورة المنتج أو اسمه ينقلك إلى نموذج الطلب مع اختيار المنتج.
  document.querySelectorAll(".product-card").forEach((card) => {
    const choose = () => chooseProduct(card.dataset.productId);
    card.querySelector(".product-media")?.addEventListener("click", choose);
    card.querySelector(".product-title-row h3")?.addEventListener("click", choose);
    card.querySelector(".product-media")?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        choose();
      }
    });
  });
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

function productMatchesSearch(product, query) {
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
  ].join(" "));
  return query.split(" ").every((word) => haystack.includes(word));
}

function setupProductSearch() {
  if (!productSearch) return;
  const syncClear = () => productSearchClear?.classList.toggle("hidden", !productSearch.value);
  productSearch.addEventListener("input", () => {
    searchQuery = productSearch.value;
    syncClear();
    renderProducts();
  });
  productSearchClear?.addEventListener("click", () => {
    productSearch.value = "";
    searchQuery = "";
    syncClear();
    renderProducts();
    productSearch.focus();
  });
  syncClear();
}

function renderProducts() {
  if (!productsGrid) return;
  const query = normalizeSearchText(searchQuery);

  /* عند البحث: شبكة نتائج مسطحة بدل صفوف الأقسام. */
  if (query) {
    const matched = PRODUCTS.filter((p) => productMatchesSearch(p, query));
    const visible = activeCategory === "all" ? matched : matched.filter((p) => sectionOf(p) === activeCategory);
    productsGrid.className = "products-grid";
    if (productSearchStatus) {
      productSearchStatus.textContent = visible.length ? `نتائج البحث: ${visible.length} منتج` : "لا توجد نتائج مطابقة لبحثك.";
      productSearchStatus.classList.remove("hidden");
    }
    productsGrid.innerHTML = visible.length
      ? visible.map(productCardHtml).join("")
      : '<p class="grid-empty">لا توجد نتائج مطابقة. جرّبي كلمة أخرى أو امسحي البحث.</p>';
    bindProductCards();
    return;
  }

  if (productSearchStatus) {
    productSearchStatus.textContent = "";
    productSearchStatus.classList.add("hidden");
  }

  /* «الكل»: صف أفقي لكل قسم (تقليب بالجانب) — أقصر بكثير من قائمة طويلة. */
  if (activeCategory === "all") {
    const groups = getCategories()
      .slice(1)
      .map((cat) => ({ cat, items: PRODUCTS.filter((p) => sectionOf(p) === cat) }))
      .filter((g) => g.items.length);
    if (!groups.length) {
      productsGrid.className = "products-grid";
      productsGrid.innerHTML = '<p class="grid-empty">لا توجد منتجات متوفرة حالياً.</p>';
      return;
    }
    productsGrid.className = "product-shelves";
    productsGrid.innerHTML = groups
      .map(
        (g) => `
      <section class="product-shelf" aria-label="${escapeAttr(g.cat)}">
        <div class="shelf-head">
          <h3>${escapeHtml(g.cat)}</h3>
          <button type="button" class="shelf-all" data-category="${escapeAttr(g.cat)}">عرض الكل</button>
        </div>
        <div class="shelf-row">${g.items.map(productCardHtml).join("")}</div>
      </section>`
      )
      .join("");
    productsGrid.querySelectorAll(".shelf-all").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.dataset.category || "all";
        renderCategoryFilters();
        renderProducts();
        categoryFilters?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  } else {
    /* قسم واحد مختار: شبكة مدمجة (عمودان على الهاتف). */
    const visible = PRODUCTS.filter((p) => sectionOf(p) === activeCategory);
    productsGrid.className = "products-grid";
    if (!visible.length) {
      productsGrid.innerHTML = '<p class="grid-empty">لا توجد منتجات في هذا القسم حالياً.</p>';
      return;
    }
    productsGrid.innerHTML = visible.map(productCardHtml).join("");
  }

  bindProductCards();
}

/* المنتج الذي اختاره الزائر قبل إنشاء الحساب — يُستكمل بعد التسجيل. */
let pendingProduct = "";

/**
 * المنتج: عميل مسجّل ومقاسه معروف → يُرسل الطلب فوراً.
 * غير ذلك → يختار المنتج وينزل إلى نموذج الطلب.
 */
function chooseProduct(productId) {
  if (!productSelect || !productId) return;
  const profile = window.SiliAccount?.profile;

  productSelect.value = String(productId);
  productSelect.dispatchEvent(new Event("change"));

  /* الشراء يحتاج حساباً. التصفح بلا حساب يبقى مفتوحاً. */
  if (!profile) {
    pendingProduct = String(productId);
    setFeedback("أنشئ حسابك لإتمام الطلب — مرة واحدة فقط، وبعدها طلبك بضغطة واحدة.", "");
    window.SiliAccount?.open("register");
    return;
  }

  /* لا طلب سريع: كل طلب يفتح صفحة الإتمام ليسأل عن المقاس وموقع التوصيل. */
  openCheckout();
  const savedSize = rememberedSize();
  const sizeSelect = document.getElementById("size");
  if (savedSize && sizeSelect && productSizes(productId).includes(savedSize)) sizeSelect.value = savedSize;
  setFeedback("اختاري المقاس، وحدّدي موقع التوصيل على الخريطة، ثم اضغطي «تأكيد الطلب».", "");
}

/* المقاسات التي تُطلب من البيانات: قائمة لكل منتج يحددها الأدمن. */
const NO_SIZE_WORDS = /اجهزة|أجهزة|جهاز|العناية بالبشرة|تجميليات/;
const DEFAULT_SIZES = ["S", "M", "L", "XL", "XXL"];

function productSizes(productId) {
  const product = PRODUCTS.find((p) => String(p.id) === String(productId));
  if (!product) return [];
  if (Array.isArray(product.sizes)) return product.sizes.map((s) => String(s).trim()).filter(Boolean);
  /* منتج قديم بلا قائمة مقاسات: الأجهزة بلا مقاس، والباقي بالمقاسات الافتراضية. */
  if (NO_SIZE_WORDS.test(`${product.section || ""} ${product.category || ""} ${product.name || ""}`)) return [];
  return DEFAULT_SIZES;
}

/*
 * حقل المقاس يتبع المنتج المختار: يظهر فقط إذا كان للمنتج مقاسات.
 * الأجهزة لا تسأل عن مقاس، فالطلب يبقى أقصر.
 */
function syncSizeField() {
  const field = document.getElementById("sizeField");
  const select = document.getElementById("size");
  const hint = document.getElementById("sizeHint");
  if (!field || !select) return;

  const sizes = productSizes(productSelect.value);
  const hasSizes = sizes.length > 0;
  const previous = select.value;

  field.classList.toggle("hidden", !hasSizes);
  field.closest(".form-row")?.classList.toggle("row-single", !hasSizes);
  select.required = hasSizes;
  select.innerHTML = hasSizes
    ? `<option value="">اختاري المقاس</option>${sizes.map((s) => `<option>${escapeHtml(s)}</option>`).join("")}`
    : "";
  if (hasSizes && sizes.includes(previous)) select.value = previous;

  if (hint) {
    hint.textContent = hasSizes
      ? `المقاسات المتوفرة: ${sizes.join(" · ")} — إن لم تكوني متأكدة اكتبي ملاحظتك مع الطلب.`
      : "";
  }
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
    email: String(formData.get("email") || "").trim(),
    address: String(formData.get("address") || "").trim(),
    location: String(formData.get("location") || document.getElementById("location")?.value || "").trim(),
    notes: String(formData.get("notes") || "").trim(),
    payment: String(formData.get("payment") || "cod"),
    hasGift: hasGiftFor(String(formData.get("product") || "").trim()),
    offer: productOffer(product),
    useWallet: document.getElementById("useWallet") ? document.getElementById("useWallet").checked : true,
  };
}

function validateForm(data) {
  if (!data.name) return "يرجى كتابة الاسم.";
  if (!data.phone) return "يرجى كتابة رقم الجوال.";
  if (!data.productId) return "يرجى اختيار المنتج.";
  /* المقاس مطلوب فقط إذا كان المنتج له مقاسات. */
  if (productSizes(data.productId).length && !data.size) return "يرجى اختيار المقاس.";
  /* الموقع مطلوب لكل طلب، حتى لا يُعتمد عنوان قديم أو عنوان شخص آخر. */
  if (!data.location) {
    return "حدّدي موقع التوصيل: اضغطي «موقعي الحالي» أو اضغطي على الخريطة. هذا ضروري ليصل المندوب إلى المكان الصحيح.";
  }
  return "";
}

function setupWhatsAppLinks() {
  const defaultMessage = `مرحباً، أرغب بالاستفسار عن المشدات الطبية والتجميلية من ${STORE.name}.`;
  const url = getWhatsAppUrl(defaultMessage);
  const float = document.getElementById("whatsappFloat");
  const footerWhatsapp = document.getElementById("footerWhatsapp");
  const offerWhatsapp = document.getElementById("offerWhatsapp");
  if (float) float.href = url;
  if (footerWhatsapp) footerWhatsapp.href = url;
  if (offerWhatsapp) {
    offerWhatsapp.href = getWhatsAppUrl(
      `مرحباً، أرغب بمعرفة تفاصيل عرض ${STORE.freeGift.name} المجاني مع المشدات من ${STORE.name}.`
    );
  }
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
  const product = PRODUCTS.find((p) => p.id === data.productId);
  siteSubmitBtn.disabled = true;
  siteSubmitBtn.textContent = "جارٍ الإرسال…";
  setFeedback("جارٍ إرسال الطلب…", "");

  let order = null;
  let failure = null;
  try {
    const result = await window.SiliApi.createOrder({
      name: data.name,
      phone: data.phone,
      email: data.email,
      address: data.address,
      location: data.location,
      note: [paymentLabel(data.payment), data.notes].filter(Boolean).join(" | "),
      items: [
        {
          id: data.productId,
          code: product ? product.code || "" : "",
          name: product ? product.name : data.product,
          size: data.size,
          qty: 1,
          price: Number(product ? product.price || 0 : 0),
        },
      ],
      useWallet: data.useWallet !== false,
    });

    order = result.order || null;
  } catch (error) {
    failure = error;
  }

  try {
    if (failure) {
      const raw = String(failure && failure.message ? failure.message : "");
      const message = /fetch|network|load failed/i.test(raw)
        ? "تعذر الوصول إلى الخادم. تحقق من الإنترنت أو أوقف مانع الإعلانات لهذا الموقع."
        : raw || "تعذر إرسال الطلب.";
      setFeedback(message, "error");
      return null;
    }
    return order;
  } finally {
    siteSubmitBtn.disabled = false;
    siteSubmitBtn.textContent = "أرسل الطلب";
  }
}
function applyAccountProfile(profile) {
  if (!profile) return;
  /* بيانات الحساب هي المرجع: تملأ الحقول وتصحح أي بيانات قديمة. */
  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el && value && el.value !== value) el.value = value;
  };
  set("name", profile.name);
  set("phone", profile.phone);
  set("address", profile.address);
}

const LAST_CONTACT_KEY = "sili_last_contact_v1";
const LAST_SIZE_KEY = "sili_last_size_v1";

/** المقاس الذي طلبه العميل آخر مرة — يسمح بالطلب بضغطة واحدة. */
function rememberedSize() {
  try {
    return localStorage.getItem(LAST_SIZE_KEY) || "";
  } catch {
    return "";
  }
}

function saveSize(size) {
  if (!size) return;
  try {
    localStorage.setItem(LAST_SIZE_KEY, size);
  } catch {
    /* التخزين ممتنع */
  }
}

/** يحفظ آخر بيانات كتبها الزائر في هذا المتصفح لملئها في المرة القادمة. */
function saveLastContact(data) {
  try {
    localStorage.setItem(
      LAST_CONTACT_KEY,
      JSON.stringify({ name: data.name, phone: data.phone, address: data.address, email: data.email }),
    );
  } catch {
    /* التخزين ممتلئ أو معطّل */
  }
  saveSize(data.size);
}

function applyLastContact() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(LAST_CONTACT_KEY) || "{}");
  } catch {
    saved = {};
  }
  const fill = (id, value) => {
    const el = document.getElementById(id);
    if (el && !el.value && value) el.value = value;
  };
  fill("name", saved.name);
  fill("phone", saved.phone);
  fill("address", saved.address);
  fill("email", saved.email);
}

/** شريط أعلى نموذج الطلب: تسجيل الدخول أو ترحيب بالحساب. */
function updateOrderAccountBar(profile) {
  const text = document.getElementById("orderAccountText");
  const loginBtn = document.getElementById("orderLoginBtn");
  const registerBtn = document.getElementById("orderRegisterBtn");
  if (!text) return;
  if (profile) {
    const wallet = Number(profile.wallet || 0);
    text.innerHTML = `مرحباً <strong>${escapeHtml(profile.name || "عميلتنا")}</strong> — بياناتك محفوظة. اضغطي «اطلبي الآن» على أي منتج ليُرسل طلبك بضغطة واحدة.${
      wallet > 0 ? ` رصيد محفظتك: <strong>${wallet} ${STORE.currency}</strong>.` : ""
    }`;
    if (loginBtn) loginBtn.textContent = "حسابي";
    registerBtn?.classList.add("hidden");
  } else {
    text.textContent = "أنشئ حسابك لإتمام الطلب — مرة واحدة فقط، وبعدها طلبك بضغطة واحدة.";
    if (loginBtn) loginBtn.textContent = "تسجيل الدخول";
    registerBtn?.classList.remove("hidden");
  }
}

/** صف استخدام رصيد المحفظة داخل نموذج الطلب. */
function updateWalletRow(profile) {
  const row = document.getElementById("walletRow");
  const amount = document.getElementById("walletAmount");
  if (!row) return;
  const wallet = Number(profile?.wallet || 0);
  row.classList.toggle("hidden", wallet <= 0);
  if (amount) amount.textContent = priceText(wallet);
  const box = document.getElementById("useWallet");
  if (box && wallet > 0 && !row.dataset.userTouched) box.checked = true;
}

function setupAccountPrefill() {
  applyLastContact();

  document.getElementById("orderLoginBtn")?.addEventListener("click", () => window.SiliAccount?.open());
  document.getElementById("orderRegisterBtn")?.addEventListener("click", () => window.SiliAccount?.open("register"));

  document.getElementById("useWallet")?.addEventListener("change", (event) => {
    const row = document.getElementById("walletRow");
    if (row) row.dataset.userTouched = event.target.checked ? "" : "1";
  });

  const sync = (profile) => {
    applyAccountProfile(profile);
    updateOrderAccountBar(profile);
    updateWalletRow(profile);

    /* بعد إنشاء الحساب نكمل طلب المنتج الذي اختاره الزائر. */
    if (profile && pendingProduct && productSelect) {
      const id = pendingProduct;
      pendingProduct = "";
      productSelect.value = id;
      productSelect.dispatchEvent(new Event("change"));
      openCheckout();
      setFeedback("حسابك جاهز. اختاري المقاس وحدّدي موقع التوصيل ثم أكدي الطلب.", "");
      document.getElementById("size")?.focus({ preventScroll: true });
    }
  };

  window.addEventListener("sili-account-change", (event) => sync(event.detail));

  const account = window.SiliAccount;
  if (!account) return;
  if (account.ready && typeof account.ready.then === "function") account.ready.then(() => sync(account.profile));
  else sync(account.profile);
}

function setupForm() {
  const locateBtn = document.getElementById("locateBtn");
  const clearMapBtn = document.getElementById("clearMapBtn");
  const locationInput = document.getElementById("location");
  const locationStatus = document.getElementById("locationStatus");
  const formOffer = document.getElementById("formOffer");
  const successBox = document.getElementById("orderSuccess");

  const updateGiftNote = () => {
    if (!formOffer) return;
    const selected = productSelect.value ? PRODUCTS.find((p) => p.id === productSelect.value) : null;
    const offer = selected ? productOffer(selected) : "";
    const eligible = selected ? Boolean(offer) : true;
    const title = formOffer.querySelector("strong");
    const note = formOffer.querySelector("span");
    formOffer.classList.toggle("is-inactive", !eligible);
    if (title) {
      title.textContent = eligible
        ? (selected ? `🎁 عرض مع طلبك: ${offer}` : `🎁 هدية مع طلبك: ${STORE.freeGift.name} مجاناً`)
        : "العرض لا يشمل هذا المنتج";
    }
    if (note) {
      note.textContent = eligible
        ? (selected ? "يُضاف تلقائياً مع هذا المنتج — بدون أي رسوم إضافية." : "تُضاف تلقائياً مع أي مشد — بدون أي رسوم إضافية.")
        : "هذا المنتج بلا عرض حالياً.";
    }
  };
  productSelect?.addEventListener("change", () => {
    updateGiftNote();
    syncSizeField();
  });
  updateGiftNote();
  syncSizeField();

  /* ---------- الخريطة: اختيار موقع التوصيل ---------- */
  const MAP_START = [33.5138, 36.2765]; // دمشق
  let map = null;
  let marker = null;

  function setLocation(lat, lng) {
    const url = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
    if (locationInput) {
      locationInput.value = url;
      locationInput.readOnly = false;
    }
    if (locationStatus) {
      locationStatus.textContent = `تم تحديد الموقع: ${lat.toFixed(5)}, ${lng.toFixed(5)} — اسحب العلامة لتصحيح المكان.`;
    }
  }

  function dropMarker(lat, lng, focus) {
    // نحفظ الإحداثيات دائماً، حتى لو لم تُحمّل الخريطة.
    setLocation(lat, lng);
    if (!map || !window.L) return;
    if (marker) marker.setLatLng([lat, lng]);
    else {
      marker = window.L.marker([lat, lng], { draggable: true }).addTo(map);
      marker.on("dragend", () => {
        const point = marker.getLatLng();
        setLocation(point.lat, point.lng);
      });
    }
    if (focus) map.setView([lat, lng], 15);
  }

  function initMap() {
    const box = document.getElementById("deliveryMap");
    if (!box || !window.L || map) return;
    map = window.L.map(box, { scrollWheelZoom: false }).setView(MAP_START, 12);
    window.L
      .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
      })
      .addTo(map);
    map.on("click", (event) => dropMarker(event.latlng.lat, event.latlng.lng));
  }

  /* الخريطة تُنشأ عند فتح صفحة الإتمام، لأنها تكون مخفية قبل ذلك. */
  window.addEventListener("sili-checkout-open", () => {
    initMap();
    setTimeout(() => {
      if (map) map.invalidateSize();
    }, 80);
  });

  function resetMap() {
    if (marker && map) {
      map.removeLayer(marker);
      marker = null;
    }
    if (locationInput) locationInput.value = "";
    if (locationStatus) locationStatus.textContent = "اضغط على الخريطة لتحديد مكان التوصيل.";
    if (map) map.setView(MAP_START, 12);
  }

  async function geoPermissionState() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) return "prompt";
      const status = await navigator.permissions.query({ name: "geolocation" });
      return status.state || "prompt";
    } catch (error) {
      return "prompt";
    }
  }

  function resetLocateBtn() {
    if (!locateBtn) return;
    locateBtn.disabled = false;
    locateBtn.textContent = "موقعي الحالي";
  }

  let geoAttempt = 0;

  function showGeoError(error) {
    if (!locationStatus) return;
    const code = error && error.code;
    locationStatus.textContent =
      code === 1
        ? "رفضت إذن الموقع. افتح رمز القفل في المتصفح ← الموقع ← السماح، ثم أعد المحاولة. أو اضغط على الخريطة."
        : code === 2
          ? "الموقع غير متاح في الجهاز. شغّل خدمة الموقع (GPS) من إعدادات الجوال، ثم أعد المحاولة. أو اضغط على الخريطة."
          : "تأخر تحديد الموقع. أعد المحاولة في مكان مكشوف، أو اضغط على الخريطة.";
  }

  /* محاولة أولى بدقة عالية، ثم محاولة عبر الشبكة إن كان GPS مغلقاً. */
  function requestLocation() {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        geoAttempt = 0;
        dropMarker(pos.coords.latitude, pos.coords.longitude, true);
        resetLocateBtn();
      },
      (error) => {
        if (geoAttempt === 0 && error && error.code !== 1) {
          geoAttempt = 1;
          if (locationStatus) locationStatus.textContent = "الموقع الدقيق غير متاح. نحاول مرة أخرى…";
          setTimeout(requestLocation, 300);
          return;
        }
        geoAttempt = 0;
        showGeoError(error);
        resetLocateBtn();
      },
      geoAttempt === 0
        ? { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
        : { enableHighAccuracy: false, timeout: 20000, maximumAge: 0 },
    );
  }

  locateBtn?.addEventListener("click", async () => {
    if (!navigator.geolocation) {
      if (locationStatus) locationStatus.textContent = "المتصفح لا يدعم تحديد الموقع. اضغط على الخريطة بدلاً من ذلك.";
      return;
    }
    locateBtn.disabled = true;
    locateBtn.textContent = "جارٍ التحديد…";

    // إن كان الإذن مقفلاً لا يظهر أي طلب إذن، فنشرح للمشتري كيف يفتحه.
    const state = await geoPermissionState();
    if (state === "denied") {
      if (locationStatus) {
        locationStatus.textContent =
          "إذن الموقع مقفل لهذا الموقع. من المتصفح: رمز القفل ← الموقع ← السماح، ثم اضغط الزر مرة أخرى. أو اضغط على الخريطة.";
      }
      resetLocateBtn();
      return;
    }
    if (locationStatus) {
      locationStatus.textContent =
        state === "prompt"
          ? "سيطلب المتصفح إذن الموقع. اضغط «سماح» ليصل المندوب إليك بدقة."
          : "جارٍ الحصول على موقعك…";
    }

    geoAttempt = 0;
    requestLocation();
  });

  clearMapBtn?.addEventListener("click", resetMap);

  /**
   * الطلب يصل إلى المتجر بطريقتين: رسالة واتساب من جوال المشتري،
   * ونسخة بريد يرسلها الخادم إلى بريد المتجر. المشتري يرى زر تأكيد واحد فقط.
   */
  function showSuccess(order, data, waWindow) {
    const details = buildOrderMessage({ ...data, order: order.number, discount: order.discount, total: order.total });
    const whatsappUrl = getWhatsAppUrl(details);
    if (waWindow) waWindow.location.href = whatsappUrl;
    if (!successBox) return;

    // إن منع المتصفح النافذة الجديدة نضع رابطاً بديلاً.
    const fallback = waWindow
      ? ""
      : `<div class="form-actions"><a class="btn btn-primary" href="${whatsappUrl}" target="_blank" rel="noopener">إرسال التفاصيل على واتساب</a></div>`;

    successBox.innerHTML = `
      <div class="order-success-card">
        <strong>تم استلام طلبك ${escapeHtml(order.number)}</strong>
        <p>حالته الآن «بالطريق إليك». سيتواصل معك المتجر على الرقم ${escapeHtml(data.phone)}.</p>
        ${
          order.discount
            ? `<p class="account-note">خصم المحفظة: ${order.discount} ${STORE.currency} — المطلوب بعد الخصم: ${order.total} ${STORE.currency}.</p>`
            : ""
        }
        ${fallback}
        <p class="account-note">أرسلنا تفاصيل الطلب إلى واتساب المتجر وإلى بريده. ${escapeHtml(successPaymentNote(data.payment))}</p>
      </div>`;
    successBox.classList.remove("hidden");
    orderForm?.classList.add("is-sent");
    successBox.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /** يرسل طلباً كاملاً إلى الخادم ويعرض النتيجة. يعيد true عند النجاح. */
  async function sendOrder(data) {
    window.SiliAccount?.rememberContact(data);
    saveLastContact(data);
    if (successBox) successBox.classList.add("hidden");

    if (!window.SiliApi || !window.SiliApi.enabled) {
      window.open(getWhatsAppUrl(buildOrderMessage(data)), "_blank", "noopener");
      setFeedback("الخادم غير مربوط الآن، فتحنا واتساب برسالة طلبك.", "");
      return false;
    }

    // نفتح نافذة واتساب الآن (داخل ضغطة الزر) كي لا يمنعها المتصفح.
    const waWindow = window.open("", "_blank");
    const order = await submitToSite(data);
    if (!order) {
      if (waWindow) waWindow.close();
      return false;
    }
    showSuccess(order, data, waWindow);
    setFeedback("");
    window.SiliAccount?.refresh();
    return true;
  }

  orderForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    /* الحساب شرط للشراء في المرة الأولى. */
    if (!window.SiliAccount?.profile) {
      setFeedback("أنشئ حسابك أولاً لإتمام الطلب.", "error");
      window.SiliAccount?.open("register");
      return;
    }

    const data = readForm();
    const error = validateForm(data);
    if (error) {
      setFeedback(error, "error");
      return;
    }
    const ok = await sendOrder(data);
    if (!ok) return;
    orderForm.reset();
    resetMap();
    applyAccountProfile(window.SiliAccount?.profile);
    applyLastContact();
  });
}

function hidePreloader() {
  const preloader = document.getElementById("preloader");
  if (!preloader) return;
  const hide = () => preloader.classList.add("hidden");
  // لا ننتظر تحميل الإعلانات والصور: نخفي شاشة التحميل بسرعة حتى يظهر المحتوى.
  setTimeout(hide, 200);
  window.addEventListener("load", hide, { once: true });
}

function init() {
  hidePreloader();
  document.getElementById("year").textContent = String(new Date().getFullYear());
  setupProductSearch();
  renderCategoryFilters();
  renderProducts();
  renderProductSelect();
  setupWhatsAppLinks();
  setupMenu();
  setupForm();
  setupAccountPrefill();
}

init();
