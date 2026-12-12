/**
 * إعلانات الموقع — ثلاثة أماكن جاهزة:
 *   left / right : شريط جانبي 160x600 (على الكمبيوتر فقط، بعيد عن المحتوى والأزرار)
 *   native       : إعلان أسفل شبكة المنتجات (يظهر على الجوال والكمبيوتر)
 *
 * الصق كود المزوّد (Adsterra وغيره) كما هو داخل علامتي الاقتباس، ثم اجعل enabled = true.
 * المكان الفارغ لا يظهر.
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

  function fill(id, html) {
    const target = document.getElementById(id);
    if (!target || !html) return;
    injectHtml(target, html);
    target.classList.add("has-ad");
  }

  if (!config.enabled) return;
  fill("adRailLeft", config.left);
  fill("adRailRight", config.right);
  fill("adNative", config.native);
})();
