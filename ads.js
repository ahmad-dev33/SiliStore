/**
 * إعلانات الموقع — ثلاثة أماكن جاهزة:
 *   left / right : شريط جانبي 160x600 (على الشاشات العريضة فقط)
 *   native       : إعلان أسفل شبكة المنتجات (جوال وكمبيوتر)
 *
 * الصق كود المزوّد (Adsterra وغيره) كما هو داخل علامتي الاقتباس، ثم اجعل enabled = true.
 * كل مساحة تظهر بعلامة «مساحة إعلانية»، والعلامة تبقى تحت الإعلان كعنوان صغير.
 * الإعلان العريض (728) يُصغَّر تلقائياً ليدخل في شاشة الجوال.
 */
window.ADS_CONFIG = {
  enabled: true,
  left: "",
  // إعلان 160x600 — الشريط الجانبي على الكمبيوتر
  right: `
    <script>
      atOptions = {
        'key' : '438531654ecb120e6414bcf9564ba758',
        'format' : 'iframe',
        'height' : 600,
        'width' : 160,
        'params' : {}
      };
    <\/script>
    <script data-cfasync="false" src="https://bauval.org/22/438531654ecb120e6414bcf9564ba758"><\/script>
  `,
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

  /**
   * يجهّز مكان الإعلان: صندوق بمقاس المزوّد يُصغَّر عند الحاجة،
   * ثم عنوان «مساحة إعلانية» يبقى ظاهراً دائماً.
   */
  function fill(id, html, width, height) {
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

    const entry = { frame, scaler, holder, width, height };
    frames.push(entry);
    fit(entry);

    // إعلان «native» يزيد طوله بعد التحميل، لذلك نعيد القياس أكثر من مرة.
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(() => fit(entry)).observe(holder);
    }
    [800, 2000, 4000, 8000].forEach((delay) => setTimeout(() => fit(entry), delay));
  }

  // يصغّر إعلان المزوّد ليدخل داخل عرض الصفحة (مهم على الجوال).
  function fit({ frame, scaler, holder, width, height }) {
    const available = frame.clientWidth || width;
    const scale = Math.min(1, available / width);
    const realHeight = Math.max(height, holder.offsetHeight || 0);
    frame.style.height = Math.round(realHeight * scale) + "px";
    scaler.style.transform = `translateX(-50%) scale(${scale})`;
  }

  fill("adRailLeft", config.left, 160, 600);
  fill("adRailRight", config.right, 160, 600);
  fill("adNative", config.native, 728, 90);
  fill("adMobile", config.mobile, 300, 250);

  window.addEventListener("resize", () => frames.forEach(fit));
  window.addEventListener("load", () => frames.forEach(fit));
})();
