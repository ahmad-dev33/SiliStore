/**
 * إعلانات جانبية.
 * 1) أنشئ حساب ناشر عند مزود إعلانات (مثال: Adsterra) وأضف موقعك.
 * 2) أنشئ وحدة إعلان مقاس 160x600.
 * 3) الصق كود الإعلان داخل علامتي الاقتباس في left و right.
 * 4) اجعل enabled = true.
 * اترك المكان فارغاً إذا لم يكن هناك إعلان، ولن يظهر شيء.
 */
window.ADS_CONFIG = {
  enabled: false,
  left: "",
  right: "",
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
})();
