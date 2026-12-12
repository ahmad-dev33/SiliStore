/**
 * السلة — تُحفظ في المتصفح، وتُرسل إلى الخادم عند تأكيد الطلب.
 * إذا لم يكن الخادم مربوطاً في config.js يُفتح الطلب في واتساب.
 */
(function () {
"use strict";

const CART_KEY = "sili_cart_v1";
const CART_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
const CART_CURRENCY = "ل.س";
const CART_WHATSAPP = "963991189602";
const API_BASE = String(window.SILI_CONFIG?.apiBase || "").replace(/\/+$/, "");

const cartModal = document.getElementById("cartModal");
const cartBtn = document.getElementById("cartBtn");
const cartClose = document.getElementById("cartClose");
const cartItemsEl = document.getElementById("cartItems");
const cartEmptyEl = document.getElementById("cartEmpty");
const cartTotalEl = document.getElementById("cartTotal");
const cartCountEl = document.getElementById("cartCount");
const cartForm = document.getElementById("cartCheckoutForm");
const cartFeedback = document.getElementById("cartFeedback");
const cartSubmit = document.getElementById("cartSubmit");

let cart = loadCart();
let busy = false;

function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  renderCart();
}

function cartTotal() {
  return cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 1), 0);
}

function money(value) {
  return `${Number(value || 0).toLocaleString("en-US")} ${CART_CURRENCY}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setCartMessage(message, type = "") {
  if (!cartFeedback) return;
  cartFeedback.textContent = message;
  cartFeedback.className = `form-feedback ${type}`.trim();
}

function renderCart() {
  if (!cartItemsEl) return;
  if (cartCountEl) {
    const count = cart.reduce((sum, item) => sum + Number(item.qty || 1), 0);
    cartCountEl.textContent = String(count);
    cartCountEl.classList.toggle("hidden", count === 0);
  }
  if (cartTotalEl) cartTotalEl.textContent = money(cartTotal());

  cartEmptyEl?.classList.toggle("hidden", cart.length > 0);
  cartForm?.classList.toggle("hidden", cart.length === 0);

  cartItemsEl.innerHTML = cart
    .map((item, index) => {
      const sizeControl = item.needSize
        ? `<select class="cart-size" data-index="${index}" aria-label="المقاس">
             <option value="">اختاري المقاس</option>
             ${CART_SIZES.map((s) => `<option ${item.size === s ? "selected" : ""}>${s}</option>`).join("")}
           </select>`
        : `<span class="cart-size-fixed">مقاس موحّد</span>`;
      return `
        <div class="cart-item">
          <img class="cart-thumb" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" loading="lazy">
          <div class="cart-item-body">
            <strong>${item.code ? `${escapeHtml(item.code)} — ` : ""}${escapeHtml(item.name)}</strong>
            <div class="cart-item-row">
              ${sizeControl}
              <div class="cart-qty">
                <button type="button" data-action="dec" data-index="${index}" aria-label="تقليل">−</button>
                <span>${item.qty}</span>
                <button type="button" data-action="inc" data-index="${index}" aria-label="زيادة">+</button>
              </div>
              <span class="cart-line-price">${money(Number(item.price || 0) * Number(item.qty || 1))}</span>
            </div>
          </div>
          <button type="button" class="cart-remove" data-action="remove" data-index="${index}" aria-label="حذف">✕</button>
        </div>
      `;
    })
    .join("");
}

function openCart() {
  renderCart();
  prefillCheckout();
  if (cartModal && typeof cartModal.showModal === "function") cartModal.showModal();
}

function prefillCheckout() {
  const profile = window.SiliAccount?.profile;
  if (!profile) return;
  const nameInput = document.getElementById("cartName");
  const phoneInput = document.getElementById("cartPhone");
  const addressInput = document.getElementById("cartAddress");
  if (nameInput && !nameInput.value) nameInput.value = profile.name || "";
  if (phoneInput && !phoneInput.value) phoneInput.value = profile.phone || "";
  if (addressInput && !addressInput.value) addressInput.value = profile.address || "";
}

function addToCart(productId) {
  const product = (Array.isArray(window.STORE_PRODUCTS) ? window.STORE_PRODUCTS : []).find(
    (p) => String(p.id) === String(productId),
  );
  if (!product) return;
  const section = product.section || "";
  const needSize = !/اجهزة|أجهزة|جهاز/.test(`${section} ${product.category || ""}`);
  const existing = cart.find((item) => String(item.id) === String(product.id) && !needSize);
  if (existing) {
    existing.qty = Math.min(20, Number(existing.qty || 1) + 1);
  } else {
    cart.push({
      id: String(product.id),
      code: product.code || "",
      name: product.name,
      price: Number(product.price || 0),
      image: product.image || "",
      size: "",
      needSize,
      qty: 1,
    });
  }
  saveCart();
  openCart();
  if (needSize) setCartMessage("اختاري المقاس لهذا المنتج قبل التأكيد.", "");
}

function cartWhatsAppMessage(data) {
  const lines = [
    "مرحباً، أرغب بطلب من Sili Store:",
    "",
    ...cart.map(
      (item) =>
        `• ${item.code ? item.code + " - " : ""}${item.name}${item.size ? ` (${item.size})` : ""} × ${item.qty} = ${money(
          item.price * item.qty,
        )}`,
    ),
    "",
    `الإجمالي: ${money(cartTotal())}`,
    `الاسم: ${data.name}`,
    `رقم الجوال: ${data.phone}`,
    `العنوان: ${data.address || "غير محدد"}`,
    `ملاحظات: ${data.note || "لا يوجد"}`,
  ];
  return `https://wa.me/${CART_WHATSAPP}?text=${encodeURIComponent(lines.join("\n"))}`;
}

async function submitCart(event) {
  event.preventDefault();
  if (busy) return;

  const name = document.getElementById("cartName").value.trim();
  const phone = document.getElementById("cartPhone").value.trim();
  const address = document.getElementById("cartAddress").value.trim();
  const note = document.getElementById("cartNote").value.trim();

  if (!cart.length) return setCartMessage("السلة فارغة.", "error");
  if (name.length < 2) return setCartMessage("اكتب الاسم.", "error");
  if (phone.length < 7) return setCartMessage("رقم الجوال غير صحيح.", "error");
  const missingSize = cart.find((item) => item.needSize && !item.size);
  if (missingSize) return setCartMessage(`اختاري المقاس: ${missingSize.name}.`, "error");

  const items = cart.map((item) => ({
    id: item.id,
    code: item.code,
    name: item.name,
    size: item.size,
    qty: item.qty,
    price: item.price,
  }));

  if (!API_BASE) {
    window.open(cartWhatsAppMessage({ name, phone, address, note }), "_blank", "noopener");
    setCartMessage("فتحنا واتساب برسالة طلبك. الخادم غير مربوط بعد، لذلك لا يُحفظ الطلب في حسابك.", "");
    return;
  }

  busy = true;
  if (cartSubmit) {
    cartSubmit.disabled = true;
    cartSubmit.textContent = "جارٍ الإرسال…";
  }
  setCartMessage("جارٍ إرسال الطلب…");

  try {
    const headers = { "Content-Type": "application/json" };
    const token = window.SiliAccount?.token;
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${API_BASE}/api/orders`, {
      method: "POST",
      headers,
      body: JSON.stringify({ items, name, phone, address, note }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "تعذر إرسال الطلب.");

    cart = [];
    saveCart();
    cartForm.reset();
    setCartMessage(
      `تم إرسال طلبك ${data.order.number}. حالته الآن «بالطريق إليك».${
        data.order.linked ? " تابعه من «حسابي»." : " أنشئ حساباً لمتابعة الطلب."
      }`,
      "success",
    );
    window.SiliAccount?.refresh();
  } catch (error) {
    const raw = String(error && error.message ? error.message : "");
    const message = /fetch|network|load failed/i.test(raw)
      ? "تعذر الوصول إلى الخادم. تحقق من الإنترنت، أو أوقف مانع الإعلانات لهذا الموقع."
      : raw || "تعذر إرسال الطلب.";
    setCartMessage(message, "error");
  } finally {
    busy = false;
    if (cartSubmit) {
      cartSubmit.disabled = false;
      cartSubmit.textContent = "تأكيد الطلب";
    }
  }
}

window.SiliCart = {
  add(productId) {
    addToCart(productId);
  },
  open() {
    openCart();
  },
  get count() {
    return cart.reduce((sum, item) => sum + Number(item.qty || 1), 0);
  },
};

function setupCart() {
  if (!cartModal) return;

  cartBtn?.addEventListener("click", openCart);
  cartClose?.addEventListener("click", () => cartModal.close());
  cartModal.addEventListener("click", (event) => {
    if (event.target === cartModal) cartModal.close();
  });

  cartItemsEl?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const item = cart[index];
    if (!item) return;

    if (button.dataset.action === "inc") item.qty = Math.min(20, Number(item.qty || 1) + 1);
    if (button.dataset.action === "dec") item.qty = Math.max(1, Number(item.qty || 1) - 1);
    if (button.dataset.action === "remove") cart.splice(index, 1);
    saveCart();
  });

  cartItemsEl?.addEventListener("change", (event) => {
    const select = event.target.closest(".cart-size");
    if (!select) return;
    const index = Number(select.dataset.index);
    if (cart[index]) {
      cart[index].size = select.value;
      saveCart();
    }
  });

  cartForm?.addEventListener("submit", submitCart);
  renderCart();
}

setupCart();
})();
