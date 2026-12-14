/**
 * إعلانات الموقع — ثلاثة أماكن جاهزة:
 *   left / right : شريط جانبي 160x600 (على الشاشات العريضة فقط)
 *   native       : إعلان أسفل شبكة المنتجات (يظهر على الجوال والكمبيوتر)
 *
 * الصق كود المزوّد (Adsterra وغيره) كما هو داخل علامتي الاقتباس، ثم اجعل enabled = true.
 * المساحة تظهر دائماً بعلامة «مساحة إعلانية»، وتُخفى العلامة وحدها بعد وصول إعلان حقيقي.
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
  // إعلان داخل الصفحة — أسفل شبكة المنتجات (جوال وكمبيوتر)
  native: `
    <script async fetchpriority="high" data-cfasync="false" src="https://bauval.org/21/ed42ceadc414710dc9ca5877d4279216"><\/script>
    <div id="container-ed42ceadc414710dc9ca5877d4279216"></div>
  `,
};

(function () {
  const config = window.ADS_CONFIG || {};
  if (!config.enabled) return;

  // innerHTML لا ينفّذ <script>، لذلك نعيد إنشاء وسوم السكربت يدوياً.
  function injectHtml(target, html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    Array.from(parsed.body.childNodes).forEach((node) => {
      if (node.tagName === "SCRIPT") {
        const script = document.createElement("script");
        Array.from(node.attributes).forEach((attr) => script.setAttribute(attr.name, attr.value));
        script.textContent = node.textContent;
        target.appendChild(script);
      } else {
        target.appendChild(document.importNode(node, true));
      }
    });
  }

  function makePlaceholder(size) {
    const box = document.createElement("div");
    box.className = "ad-placeholder";
    box.innerHTML = `<span>مساحة إعلانية</span><small>${size}</small>`;
    return box;
  }

  /**
   * يملأ مكان الإعلان بكود المزوّد، ويترك علامة واضحة إن لم يصل إعلان.
   * العلامة تُزال تلقائياً بعد وصول إعلان حقيقي.
   */
  function fill(id, html, size) {
    const target = document.getElementById(id);
    if (!target) return;

    const holder = document.createElement("div");
    holder.className = "ad-holder";
    target.appendChild(holder);
    if (html) injectHtml(holder, html);

    target.classList.add("has-ad");
    if (!html) return;

    const placeholder = makePlaceholder(size);
    target.appendChild(placeholder);
    [2000, 5000, 9000].forEach((delay) => {
      setTimeout(() => {
        if (holder.offsetHeight >= 40) placeholder.remove();
      }, delay);
    });
  }

  fill("adRailLeft", config.left, "160 × 600");
  fill("adRailRight", config.right, "160 × 600");
  fill("adNative", config.native, "728 × 90");
})();
