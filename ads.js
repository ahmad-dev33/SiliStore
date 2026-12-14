/**
 * إعلانات الموقع — كل الأكواد مكتوبة داخل index.html وتُنفَّذ مع تحميل الصفحة:
 *   left / right : شريط جانبي 160x600 في #adRailLeft و #adRailRight.
 *   banner       : بانر 300x250 أسفل شبكة المنتجات في #adBanner.
 *   wide         : بانر عريض 728x90 فوق الفوتر في #adWide.
 *
 * هذا الملف يضبط المقاس والتصغير فقط، ويُظهر المساحة بعد أن يصل محتواها.
 * البانر العريض (728) يُصغَّر تلقائياً ليدخل في شاشة الجوال.
 */
window.ADS_CONFIG = {
  enabled: true,
};

(function () {
  const config = window.ADS_CONFIG || {};
  if (!config.enabled) return;

  // innerHTML لا ينفّذ <script>، لذلك نعيد إنشاء الوسوم يدوياً:
  // نضيف العناصر العادية أولاً، ثم السكربت، حتى يجد مكانه جاهزاً.
  function injectHtml(target, html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const nodes = Array.from(parsed.body.childNodes);
    const scripts = [];

    nodes.forEach((node) => {
      if (node.tagName === "SCRIPT") {
        scripts.push(node);
        return;
      }
      target.appendChild(document.importNode(node, true));
    });

    scripts.forEach((node) => {
      const script = document.createElement("script");
      Array.from(node.attributes).forEach((attr) => script.setAttribute(attr.name, attr.value));
      script.textContent = node.textContent;
      target.appendChild(script);
    });
  }

  const frames = [];
  const MOBILE_MAX = 719;

  // يصغّر إعلان المزوّد ليدخل داخل عرض الصفحة (مهم على الجوال).
  function fit({ frame, scaler, holder, width, height, maxHeight }) {
    const available = frame.clientWidth || width;
    const realHeight = Math.max(height, (holder && holder.offsetHeight) || 0);
    let scale = Math.min(1, available / width);

    if (maxHeight && window.innerWidth <= MOBILE_MAX) {
      const capped = maxHeight / realHeight;
      if (capped < scale) scale = capped;
    }

    frame.style.height = Math.round(realHeight * scale) + "px";
    scaler.style.transform = `translateX(-50%) scale(${scale})`;
  }

  // يسجّل صندوق إعلان موجود في الصفحة ويعيد قياسه عند تغيّر المحتوى أو المقاس.
  function track(frame, width, height, maxHeight) {
    const scaler = frame.querySelector(".ad-scaler");
    const holder = frame.querySelector(".ad-holder");
    if (!scaler) return null;

    const entry = { frame, scaler, holder, width, height, maxHeight };
    frames.push(entry);
    fit(entry);

    if (typeof ResizeObserver === "function") {
      // نراقب مكان الإعلان أيضاً: عرض الحاوية يتغيّر عند تدوير الجوال أو تغيير المقاس.
      const observer = new ResizeObserver(() => fit(entry));
      if (holder) observer.observe(holder);
      observer.observe(frame);
    }
    [800, 2000, 4000, 8000].forEach((delay) => setTimeout(() => fit(entry), delay));
    return entry;
  }

  // الأشرطة الجانبية: الكود مكتوب داخل index.html ويُنفَّذ مع تحميل الصفحة.
  // هنا نضيف المقاس والتصغير فقط، ونُظهر الشريط إذا كان فيه كود.
  function setupRails() {
    ["adRailLeft", "adRailRight"].forEach((id) => {
      const rail = document.getElementById(id);
      if (!rail) return;

      const frame = rail.querySelector(".ad-frame");
      const holder = rail.querySelector(".ad-holder");
      if (!frame || !holder) return;

      const hasCode = holder.innerHTML.trim() !== "";
      if (!hasCode) {
        rail.classList.add("ad-empty");
        return;
      }

      rail.classList.add("has-ad", "has-code");
      track(frame, 160, 600, 0);
    });
  }

  // مساحة إعلان كودها مكتوب داخل index.html: نضيف المقاس والتصغير فقط.
  // إذا لم يصل محتواها نُخفيها حتى لا تبقى مساحة فارغة.
  function setupSlot(id, width, height, maxHeight) {
    const slot = document.getElementById(id);
    if (!slot) return;
    const frame = slot.querySelector(".ad-frame");
    const holder = slot.querySelector(".ad-holder");
    if (!frame || !holder) return;
    if (holder.innerHTML.trim() === "") {
      slot.classList.add("ad-empty");
      return;
    }
    slot.classList.add("has-ad", "has-code");
    track(frame, width, height, maxHeight);
  }

  // إعلان نيتف داخل رسالة تأكيد الطلب.
  // لا يُحمّل مع الصفحة: يُحمّل فقط عندما تصبح الرسالة مرئية، حتى لا يُحتسب ظهور مخفي.
  const ORDER_AD_HTML = `
    <div id="container-ed42ceadc414710dc9ca5877d4279216"></div>
    <script async data-cfasync="false" src="https://bauval.org/21/ed42ceadc414710dc9ca5877d4279216"><\/script>
  `;
  let orderAdShown = false;

  window.SiliAds = {
    showOrderAd() {
      const slot = document.getElementById("orderAd");
      if (!slot || orderAdShown) return;
      orderAdShown = true;

      const frame = document.createElement("div");
      frame.className = "ad-frame";
      const scaler = document.createElement("div");
      scaler.className = "ad-scaler";
      scaler.style.width = "728px";
      scaler.style.height = "90px";
      const holder = document.createElement("div");
      holder.className = "ad-holder";
      const note = document.createElement("div");
      note.className = "ad-note";
      note.textContent = "مساحة إعلانية";

      scaler.appendChild(holder);
      frame.appendChild(scaler);
      slot.appendChild(frame);
      slot.appendChild(note);
      slot.classList.add("has-ad", "has-code");

      injectHtml(holder, ORDER_AD_HTML);
      track(frame, 728, 90, 230);
    },
  };

  setupRails();
  setupSlot("adBanner", 300, 250, 0);
  setupSlot("adWide", 728, 90, 0);

  window.addEventListener("resize", () => {
    frames.forEach(fit);
    // إعادة القياس بعد أن يستقر التخطيط الجديد للمقاس.
    setTimeout(() => frames.forEach(fit), 250);
  });
  window.addEventListener("load", () => frames.forEach(fit));
})();
