/**
 * إعلانات الموقع:
 *   left / right : شريط جانبي 160x600 — الكود مكتوب داخل index.html في #adRailLeft و #adRailRight
 *                  (لأن كود Adsterra يحتاج أن يُنفَّذ مع تحميل الصفحة، لا بعدها).
 *   native       : إعلان أسفل شبكة المنتجات (جوال وكمبيوتر)
 *   mobile       : إعلان 300x250 للجوال
 *
 * الصق كود المزوّد (Adsterra وغيره) كما هو داخل علامتي الاقتباس، ثم اجعل enabled = true.
 * كل مساحة تظهر بعلامة «مساحة إعلانية»، والعلامة تبقى تحت الإعلان كعنوان صغير.
 * الإعلان العريض (728) يُصغَّر تلقائياً ليدخل في شاشة الجوال.
 */
window.ADS_CONFIG = {
  enabled: true,
  // إعلان داخل الصفحة — أسفل شبكة المنتجات (شاشة عريضة)
  native: `
    <div id="container-ed42ceadc414710dc9ca5877d4279216"></div>
    <script async fetchpriority="high" data-cfasync="false" src="https://bauval.org/21/ed42ceadc414710dc9ca5877d4279216"><\/script>
  `,
  // إعلان الجوال 300x250 — أنشئ وحدة بهذا المقاس في Adsterra ثم الصق كودها هنا.
  mobile: "",
};

(function () {
  const config = window.ADS_CONFIG || {};
  if (!config.enabled) return;

  // innerHTML لا ينفّذ <script>، لذلك نعيد إنشاء الوسوم يدوياً.
  // نضيف العناصر العادية أولاً (مثل #container-...) ثم السكربتات،
  // حتى يجد سكربت الإعلان مكانه جاهزاً في الصفحة.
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
  // أقصى ارتفاع لإعلان الجوال حتى لا يطول السكرول في الصفحة.
  const MOBILE_AD_MAX_HEIGHT = 230;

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

  /**
   * يجهّز مكان إعلان جديد: صندوق بمقاس المزوّد يُصغَّر عند الحاجة،
   * ثم عنوان «مساحة إعلانية» يبقى ظاهراً دائماً.
   */
  function fill(id, html, width, height, maxHeight) {
    const target = document.getElementById(id);
    if (!target) return;

    const frame = document.createElement("div");
    frame.className = "ad-frame";

    const scaler = document.createElement("div");
    scaler.className = "ad-scaler";
    scaler.style.width = width + "px";
    scaler.style.height = height + "px";
    frame.appendChild(scaler);

    const holder = document.createElement("div");
    holder.className = "ad-holder";
    scaler.appendChild(holder);

    const note = document.createElement("div");
    note.className = "ad-note";
    note.textContent = html ? "مساحة إعلانية" : `مساحة إعلانية · ${width} × ${height}`;

    target.appendChild(frame);
    target.appendChild(note);
    target.classList.add("has-ad");
    if (html) target.classList.add("has-code");
    else target.classList.add("ad-empty");

    if (html) injectHtml(holder, html);

    track(frame, width, height, maxHeight);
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

  // الإعلان العريض 728x90 فوق الفوتر: الكود مكتوب داخل index.html.
  function setupWide() {
    const slot = document.getElementById("adWide");
    if (!slot) return;
    const frame = slot.querySelector(".ad-frame");
    const holder = slot.querySelector(".ad-holder");
    if (!frame || !holder) return;
    if (holder.innerHTML.trim() === "") {
      slot.classList.add("ad-empty");
      return;
    }
    slot.classList.add("has-ad", "has-code");
    track(frame, 728, 90, 0);
  }

  setupRails();
  setupWide();
  fill("adNative", config.native, 728, 90, MOBILE_AD_MAX_HEIGHT);
  fill("adMobile", config.mobile, 300, 250, 0);

  window.addEventListener("resize", () => {
    frames.forEach(fit);
    // إعادة القياس بعد أن يستقر التخطيط الجديد للمقاس.
    setTimeout(() => frames.forEach(fit), 250);
  });
  window.addEventListener("load", () => frames.forEach(fit));
})();
