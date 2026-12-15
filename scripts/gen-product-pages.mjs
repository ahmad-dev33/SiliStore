/**
 * مولد صفحات المنتجات الثابتة.
 * يقرأ products.js ويكتب صفحة لكل منتج في p/<slug>/index.html
 * التشغيل: node /tmp/gen_product_pages.mjs
 */
import fs from 'fs';
import path from 'path';

const SITE = 'https://silistore.pages.dev';
const PHONE = '963991189602';
const CURRENCY = 'ل.س';
const FALLBACK_IMG = `${SITE}/Gemini_Generated_Image_10uisp10uisp10ui.jpg`;

const window = {};
new Function('window', fs.readFileSync('products.js', 'utf8'))(window);
const products = (window.STORE_PRODUCTS || []).filter((p) => p && p.available !== false);

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const slugOf = (p) =>
  String(p.code || p.id || '')
    .trim()
    .toLowerCase()
    .replace(/\+/g, '-plus')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const fileUrl = (name) => {
  const s = String(name || '').trim();
  if (/^data:/i.test(s)) return '';
  if (/^https?:/i.test(s)) return s;
  const clean = s.replace(/^\.?\//, '').replace(/^assets\//, '');
  return `${SITE}/${clean.split('/').map(encodeURIComponent).join('/').replace(/%28/g, '(').replace(/%29/g, ')')}`;
};

const srcOf = (p) => {
  const s = String(p.image || '').trim();
  if (/^data:/i.test(s)) return s;
  return fileUrl(s) || '/Gemini_Generated_Image_10uisp10uisp10ui.jpg';
};

const money = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return 'تواصل للسعر';
  return `${num} ${CURRENCY}`;
};

/* عنوان الصفحة: اسم المنتج + السعر + اسم المتجر */
const titleOf = (p) => {
  const base = p.price > 0 ? `${p.name} — ${money(p.price)} | Sili Store` : `${p.name} | Sili Store`;
  return base.length > 65 ? `${p.name} | Sili Store` : base;
};

/* الوصف: نص المنتج + السعر + المقاسات، بحد 158 حرفاً */
const descOf = (p) => {
  const sizes = Array.isArray(p.sizes) && p.sizes.length ? `المقاسات: ${p.sizes.join('، ')}. ` : '';
  let d = `${String(p.description || p.name).replace(/\s+/g, ' ').trim()} `;
  const tail = `${sizes}${money(p.price)}. توصيل في سوريا ودفع عند الاستلام أو شام كاش.`;
  const room = 158 - tail.length;
  if (d.length > room) d = d.slice(0, Math.max(0, room - 1)).trim() + '… ';
  return (d + tail).slice(0, 158);
};

const waUrl = (p) =>
  `https://wa.me/${PHONE}?text=${encodeURIComponent(
    `مرحباً، أرغب بطلب ${p.code ? p.code + ' - ' : ''}${p.name} (${money(p.price)})`
  )}`;

const sizesHtml = (p) =>
  Array.isArray(p.sizes) && p.sizes.length
    ? `<ul class="chips">${p.sizes.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`
    : '<p class="muted">هذا المنتج بمقاس واحد.</p>';

const jsonLd = (p, url, img, related) => {
  const graph = [
    {
      '@type': 'Product',
      name: p.name,
      sku: p.code || p.id,
      description: String(p.description || '').trim(),
      image: [img && !img.startsWith('data:') ? img : FALLBACK_IMG],
      brand: { '@type': 'Brand', name: 'Sili Store' },
      category: p.category || 'مشدات وكورسيهات',
      url,
      offers: {
        '@type': 'Offer',
        url,
        price: Number(p.price) || 0,
        priceCurrency: 'SYP',
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@type': 'Organization', name: 'Sili Store' },
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Sili Store', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: p.category || 'المنتجات', item: `${SITE}/#products` },
        { '@type': 'ListItem', position: 3, name: p.name, item: url },
      ],
    },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
};

const relatedHtml = (p, list) => {
  if (!list.length) return '';
  return `<section class="related">
    <h2>منتجات من نفس المجموعة</h2>
    <div class="rel-grid">
      ${list
        .map(
          (r) => `<a class="rel-card" href="/p/${slugOf(r)}/">
        <span class="rel-img">${/<^/.test('') ? '' : ''}<img src="${esc(srcOf(r))}" alt="${esc(r.name)}" loading="lazy" decoding="async" width="120" height="120"></span>
        <span class="rel-name">${esc(r.name)}</span>
        <span class="rel-price">${esc(money(r.price))}</span>
      </a>`
        )
        .join('')}
    </div>
  </section>`;
};

const page = (p, related) => {
  const slug = slugOf(p);
  const url = `${SITE}/p/${slug}/`;
  const img = fileUrl(p.image);
  const title = titleOf(p);
  const desc = descOf(p);
  const category = p.category || 'مشدات وكورسيهات';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="theme-color" content="#f7efe8">
  <link rel="canonical" href="${url}">
  <link rel="icon" type="image/svg+xml" href="/assets/brand/sili-mark.svg">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="Sili Store">
  <meta property="og:locale" content="ar_SY">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${esc(img || FALLBACK_IMG)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${esc(img || FALLBACK_IMG)}">
  <script type="application/ld+json">
${jsonLd(p, url, img, related)}
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root{--primary:#8b5e4b;--primary-dark:#6f4a3a;--ink:#2b211d;--muted:#756761;--bg:#fcf8f5;--line:#eddfd4}
    *{box-sizing:border-box}
    body{margin:0;background:var(--bg);color:var(--ink);font-family:Cairo,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.7}
    a{color:inherit}
    .wrap{width:100%;max-width:1180px;margin:0 auto;padding:0 18px}
    header{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
    .bar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0}
    .brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800}
    .brand img{width:38px;height:38px;border-radius:50%;background:#fbf6f1}
    .bar-links{display:flex;align-items:center;gap:14px;font-size:.92rem;font-weight:700}
    .bar-links a{text-decoration:none;color:var(--primary)}
    .crumbs{padding:16px 0 0;font-size:.85rem;color:var(--muted)}
    .crumbs a{color:var(--primary);text-decoration:none}
    main{padding:18px 0 44px}
    .card{display:grid;grid-template-columns:1.05fr 1fr;gap:26px;background:#fff;border:1px solid var(--line);border-radius:22px;padding:22px;box-shadow:0 14px 40px rgba(139,94,75,.10)}
    @media(max-width:820px){.card{grid-template-columns:1fr;padding:16px}}
    .media{background:#fbf6f1;border-radius:16px;overflow:hidden;display:grid;place-items:center;min-height:260px}
    .media img{width:100%;height:auto;display:block;object-fit:cover}
    .badge{display:inline-block;margin:0 0 8px;background:#f3e5db;color:var(--primary-dark);border-radius:999px;padding:4px 12px;font-size:.78rem;font-weight:700}
    h1{margin:0 0 6px;font-size:1.5rem;line-height:1.35}
    .code{display:inline-block;margin:0 0 10px;font-size:.8rem;letter-spacing:.04em;color:var(--muted);background:#f7efe8;border-radius:8px;padding:2px 8px}
    .price{font-size:1.5rem;font-weight:800;color:var(--primary);margin:8px 0}
    .price small{font-size:.85rem;font-weight:600;color:var(--muted)}
    .desc{margin:0 0 14px;color:#4a3c36}
    .chips{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin:0 0 16px}
    .chips li{border:1.5px solid var(--line);background:#fff;border-radius:10px;padding:6px 14px;font-weight:700;font-size:.9rem}
    .muted{color:var(--muted);font-size:.92rem}
    .actions{display:flex;flex-wrap:wrap;gap:10px;margin:6px 0 18px}
    .btn{display:inline-block;text-decoration:none;border-radius:999px;padding:12px 22px;font-weight:700;font-size:.95rem}
    .btn-primary{background:var(--primary);color:#fff;box-shadow:0 10px 22px rgba(139,94,75,.26)}
    .btn-ghost{background:#fff;color:var(--primary);border:1.5px solid var(--primary)}
    .facts{list-style:none;padding:0;margin:0;display:grid;gap:8px;font-size:.92rem}
    .facts li{display:flex;gap:8px;align-items:flex-start;background:#fbf6f1;border-radius:12px;padding:9px 12px}
    .facts b{color:var(--primary-dark)}
    .ad-slot{margin:26px 0 0;display:flex;flex-direction:column;align-items:center;gap:8px;min-height:120px}
    .ad-slot .ad-holder{width:100%;max-width:728px;display:flex;justify-content:center;overflow:hidden}
    .ad-note{font-size:.72rem;letter-spacing:.04em;color:#a99991}
    .related{margin-top:34px}
    .related h2{font-size:1.1rem;margin:0 0 14px}
    .rel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}
    .rel-card{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px;text-decoration:none;transition:transform .18s ease,box-shadow .18s ease}
    .rel-card:hover{transform:translateY(-3px);box-shadow:0 12px 26px rgba(139,94,75,.14)}
    .rel-img img{width:100%;height:120px;object-fit:cover;border-radius:10px;background:#fbf6f1}
    .rel-name{font-weight:700;font-size:.9rem;line-height:1.45}
    .rel-price{color:var(--primary);font-weight:700;font-size:.85rem}
    footer{border-top:1px solid var(--line);background:#fff;padding:22px 0;font-size:.88rem;color:var(--muted)}
    footer .wrap{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center}
    .foot-links{display:flex;flex-wrap:wrap;gap:14px}
    footer a{color:var(--primary);text-decoration:none;font-weight:700}
  </style>
</head>
<body>
  <header>
    <div class="wrap bar">
      <a class="brand" href="/"><img src="/assets/brand/sili-mark.svg" alt="Sili Store" width="38" height="38"><span>Sili Store</span></a>
      <nav class="bar-links">
        <a href="/#products">كل المنتجات</a>
        <a href="/#offer">العرض</a>
        <a href="${esc(waUrl(p))}" target="_blank" rel="noopener">اطلبي الآن</a>
      </nav>
    </div>
  </header>
  <main class="wrap">
    <nav class="crumbs"><a href="/">الرئيسية</a> › <a href="/#products">${esc(category)}</a> › <span>${esc(p.name)}</span></nav>
    <article class="card">
      <div class="media">
        <img src="${esc(srcOf(p))}" alt="${esc(p.name)}${p.code ? ' — ' + esc(p.code) : ''}" width="900" height="900" loading="eager" fetchpriority="high" decoding="async">
      </div>
      <div>
        ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
        <h1>${esc(p.name)}</h1>
        ${p.code ? `<span class="code">${esc(p.code)}</span>` : ''}
        <div class="price">${esc(money(p.price))}</div>
        <p class="desc">${esc(String(p.description || '').trim())}</p>
        ${sizesHtml(p)}
        <div class="actions">
          <a class="btn btn-primary" href="${esc(waUrl(p))}" target="_blank" rel="noopener">اطلبي عبر واتساب</a>
          <a class="btn btn-ghost" href="/#products">تصفحي باقي المنتجات</a>
        </div>
        <ul class="facts">
          <li><b>الدفع:</b> عند الاستلام أو شام كاش (تحويل إلى المحفظة).</li>
          <li><b>التوصيل:</b> في سوريا، بعد تحديد موقعك على الخريطة.</li>
          <li><b>المجموعة:</b> ${esc(category)}</li>
        </ul>
      </div>
    </article>
    <section class="ad-slot" data-ad-id="product-native" aria-label="مساحة إعلانية">
      <div class="ad-holder" id="container-ed42ceadc414710dc9ca5877d4279216"></div>
      <span class="ad-note">مساحة إعلانية</span>
      <script async data-cfasync="false" src="https://bauval.org/21/ed42ceadc414710dc9ca5877d4279216"></script>
    </section>
    ${relatedHtml(p, related)}
  </main>
  <footer>
    <div class="wrap">
      <span>Sili Store — مشدات وكورسيهات طبية وتجميلية</span>
      <nav class="foot-links">
        <a href="/about/">من نحن</a>
        <a href="/shipping/">الشحن</a>
        <a href="/returns/">الاستبدال والإرجاع</a>
        <a href="/privacy/">الخصوصية</a>
        <a href="/track/">تتبع الطلب</a>
        <a href="/">العودة إلى المتجر</a>
      </nav>
    </div>
  </footer>
  <script src="/config.js"></script>
  <script src="/api.js"></script>
  <script src="/analytics.js?v=20261215"></script>
</body>
</html>
`;
};

/* التوليد */
const used = new Map();
products.forEach((p) => {
  const s = slugOf(p);
  if (!s) console.warn('SKIP (no slug):', p.id, p.name);
  if (used.has(s)) console.warn('COLLISION:', s, used.get(s), p.name);
  used.set(s, p.name);
});

let written = 0;
products.forEach((p) => {
  const slug = slugOf(p);
  if (!slug) return;
  const related = products
    .filter((r) => r !== p && r.category === p.category)
    .slice(0, 4);
  const dir = path.join('p', slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(p, related), 'utf8');
  written += 1;
});

/* تحديث الخريطة */
const today = new Date().toISOString().slice(0, 10);
const urls = [
  { loc: `${SITE}/`, pri: '1.0', freq: 'weekly' },
  { loc: `${SITE}/about/`, pri: '0.4', freq: 'monthly' },
  { loc: `${SITE}/shipping/`, pri: '0.4', freq: 'monthly' },
  { loc: `${SITE}/returns/`, pri: '0.4', freq: 'monthly' },
  { loc: `${SITE}/privacy/`, pri: '0.3', freq: 'yearly' },
  ...products.map((p) => ({ loc: `${SITE}/p/${slugOf(p)}/`, pri: '0.8', freq: 'monthly' })),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.pri}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
fs.writeFileSync('sitemap.xml', sitemap, 'utf8');

/* أسعار المنتجات للخادم: الخادم يحسب الطلب من هذه القائمة لا من المتصفح. */
const catalog = products.map((p) => ({
  id: p.id,
  code: p.code || '',
  name: p.name,
  price: Number(p.price) || 0,
}));
fs.writeFileSync(
  path.join('worker', 'src', 'catalog.js'),
  `/**\n * قائمة أسعار المنتجات للخادم (مولّدة من products.js — لا تحررها يدوياً).\n * أعد التوليد: node scripts/gen-product-pages.mjs\n */\nexport const CATALOG = ${JSON.stringify(catalog, null, 2)};\n`,
  'utf8',
);
console.log('catalog written: worker/src/catalog.js | items:', catalog.length);

console.log('pages written:', written, '| sitemap urls:', urls.length);
console.log('files:', products.map((p) => `p/${slugOf(p)}/index.html`).join(' '));
