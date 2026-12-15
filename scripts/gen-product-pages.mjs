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
const FALLBACK_IMG = `${SITE}/assets/images/full-body-shapewear-black.webp`;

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
  if (!s || /^data:/i.test(s)) return '';
  if (/^https?:/i.test(s)) return s;
  const clean = s.replace(/^\.?\//, '');
  return `${SITE}/${clean.split('/').map(encodeURIComponent).join('/')}`;
};

const srcOf = (p) => {
  const s = String(p.image || '').trim();
  if (/^data:/i.test(s)) return s;
  return fileUrl(s) || '/assets/images/full-body-shapewear-black.webp';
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

/* روابط أقسام المنتجات /c/<slug>/ */
const CAT_SLUGS = {
  'اجهزة': 'devices',
  'المجموعة E - مشدات رجالية': 'men-e',
  'المجموعة G - مشدات نسائية طويلة': 'women-long-g',
  'المجموعة M - مشدات سفلية': 'lower-m',
  'المجموعة H - مشدات الذراعين والظهر': 'arms-back-h',
  'المجموعة K - مشدات الأرداف وتعبئة الدهون': 'buttocks-k',
  'المجموعة D - مشدات البطن النسائية': 'women-abdomen-d',
  'المجموعة A - مشدات الصدر والجسم العلوي': 'chest-upper-body-a',
  'المجموعة S - مشدات الوجه والرقبة': 'face-neck-s',
  'المجموعة B - أحزمة البطن': 'abdominal-belt-b',
  'المجموعة C - مشدات البطن والأفخاذ بحمالات': 'abdomen-thighs-straps-c',
  'العناية بالبشرة': 'skin-care',
};
const catSlugOf = (category) => {
  const c = String(category || '').trim();
  if (CAT_SLUGS[c]) return CAT_SLUGS[c];
  const m = c.match(/المجموعة\s+([A-Za-z])/);
  if (m) return `group-${m[1].toLowerCase()}`;
  const ascii = c.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return ascii ? `cat-${ascii}` : 'other';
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
        { '@type': 'ListItem', position: 2, name: p.category || 'المنتجات', item: `${SITE}/c/${catSlugOf(p.category || '')}/` },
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
    .reviews{margin-top:34px;background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px}
    .reviews h2{font-size:1.1rem;margin:0 0 10px}
    .review-summary{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;color:var(--muted);font-size:.92rem}
    .review-stars-static{color:#d99a2b;letter-spacing:2px;font-size:1.05rem}
    .review-item{border-top:1px solid var(--line);padding:10px 0}
    .review-item strong{display:block;font-size:.92rem}
    .review-item .review-stars-static{font-size:.9rem}
    .review-item p{margin:4px 0 0;color:#4a3c36;font-size:.92rem}
    .review-item time{font-size:.78rem;color:var(--muted)}
    .review-form{margin-top:14px;border-top:1px solid var(--line);padding-top:14px}
    .review-form h3{margin:0 0 8px;font-size:1rem}
    .review-stars{display:flex;gap:4px;margin-bottom:8px}
    .review-stars .star{background:none;border:0;font-size:1.6rem;line-height:1;cursor:pointer;color:#d8cfc8;padding:0}
    .review-stars .star.on{color:#d99a2b}
    .review-form textarea{width:100%;border:1.5px solid var(--line);border-radius:12px;padding:10px 12px;font:inherit;margin-bottom:10px;resize:vertical}
    .cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin:18px 0}
    .cat-card{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px;text-decoration:none;box-shadow:0 8px 24px rgba(139,94,75,.07);transition:transform .18s ease,box-shadow .18s ease}
    .cat-card:hover{transform:translateY(-3px);box-shadow:0 12px 26px rgba(139,94,75,.14)}
    .cat-card img{width:100%;height:200px;object-fit:cover;border-radius:12px;background:#fbf6f1}
    .cat-card strong{font-size:.95rem;font-weight:700}
    .cat-price{color:var(--primary);font-weight:700;font-size:.9rem}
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
    <nav class="crumbs"><a href="/">الرئيسية</a> › <a href="/c/${catSlugOf(category)}/">${esc(category)}</a> › <span>${esc(p.name)}</span></nav>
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
    <section class="ad-slot" data-ad-id="product-banner" aria-label="مساحة إعلانية">
      <div class="ad-holder">
        <script>
          atOptions = {
            'key' : 'eb8fb9596d1aa99c097c96400781c22e',
            'format' : 'iframe',
            'height' : 250,
            'width' : 300,
            'params' : {}
          };
        </script>
        <script data-cfasync="false" src="https://bauval.org/22/eb8fb9596d1aa99c097c96400781c22e"></script>
      </div>
      <span class="ad-note">مساحة إعلانية</span>
    </section>
    ${relatedHtml(p, related)}
    <section class="reviews" id="reviews" data-product-id="${esc(String(p.id))}">
      <h2>تقييمات العملاء</h2>
      <div class="review-summary" id="reviewSummary"><span class="muted">جارٍ تحميل التقييمات…</span></div>
      <div class="review-list" id="reviewList"></div>
      <form class="review-form hidden" id="reviewForm" novalidate>
        <h3>أضف تقييمك</h3>
        <div class="review-stars" id="reviewStars" role="radiogroup" aria-label="تقييمك من 5">
          <button type="button" class="star" data-star="1" aria-label="1 من 5">★</button>
          <button type="button" class="star" data-star="2" aria-label="2 من 5">★</button>
          <button type="button" class="star" data-star="3" aria-label="3 من 5">★</button>
          <button type="button" class="star" data-star="4" aria-label="4 من 5">★</button>
          <button type="button" class="star" data-star="5" aria-label="5 من 5">★</button>
        </div>
        <textarea id="reviewComment" maxlength="300" rows="3" placeholder="اكتب رأيك في المنتج (اختياري)"></textarea>
        <button type="submit" class="btn btn-primary" id="reviewSubmit">إرسال التقييم</button>
        <p class="muted" id="reviewMsg" role="status" aria-live="polite"></p>
      </form>
      <p class="muted"><a href="/#top" id="reviewLoginLink">سجّل الدخول من الصفحة الرئيسية</a> لإضافة تقييمك.</p>
    </section>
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
  <script src="/reviews.js?v=20261228" defer></script>
  <script src="/analytics.js?v=20261215"></script>
</body>
</html>
`;
};

/* صفحة قسم /c/<slug>/ */
const catPage = (category, slug, list) => {
  const url = `${SITE}/c/${slug}/`;
  const title = `${category} | Sili Store`;
  const desc = `تصفّح ${category} من Sili Store: ${list.length} منتجاً بأسعار بالليرة السورية. اطلب عبر الموقع أو واتساب، دفع عند الاستلام أو شام كاش.`.slice(0, 158);
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        description: desc,
        url,
        inLanguage: 'ar',
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: list.map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${SITE}/p/${slugOf(p)}/`,
            name: p.name,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Sili Store', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: category, item: url },
        ],
      },
    ],
  };
  const cards = list
    .map(
      (p) => `<a class="cat-card" href="/p/${slugOf(p)}/">
        <img src="${esc(srcOf(p))}" alt="${esc(p.name)}" loading="lazy" decoding="async" width="400" height="400">
        <strong>${esc(p.name)}</strong>
        ${p.code ? `<span class="muted" style="font-size:.8rem">${esc(p.code)}</span>` : ''}
        <span class="cat-price">${esc(money(p.price))}</span>
      </a>`,
    )
    .join('\n      ');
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
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Sili Store">
  <meta property="og:locale" content="ar_SY">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${FALLBACK_IMG}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/pages.css">
  <style>
    .cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin:18px 0}
    .cat-card{display:flex;flex-direction:column;gap:6px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px;text-decoration:none;box-shadow:0 8px 24px rgba(139,94,75,.07);transition:transform .18s ease,box-shadow .18s ease}
    .cat-card:hover{transform:translateY(-3px);box-shadow:0 12px 26px rgba(139,94,75,.14)}
    .cat-card img{width:100%;height:200px;object-fit:cover;border-radius:12px;background:#fbf6f1}
    .cat-card strong{font-size:.95rem;font-weight:700;color:var(--ink)}
    .cat-card .muted{color:var(--muted)}
    .cat-price{color:var(--primary);font-weight:700;font-size:.9rem}
    .ad-slot{margin:26px 0 0;display:flex;flex-direction:column;align-items:center;gap:8px;min-height:120px}
    .ad-slot .ad-holder{width:100%;max-width:728px;display:flex;justify-content:center;overflow:hidden}
    .ad-note{font-size:.72rem;letter-spacing:.04em;color:#a99991}
  </style>
</head>
<body>
  <header>
    <div class="wrap bar">
      <a class="brand" href="/"><img src="/assets/brand/sili-mark.svg" alt="Sili Store" width="38" height="38"><span>Sili Store</span></a>
      <nav class="bar-links">
        <a href="/#products">كل المنتجات</a>
        <a href="/track/">تتبع الطلب</a>
        <a href="https://wa.me/${PHONE}" target="_blank" rel="noopener">واتساب</a>
      </nav>
    </div>
  </header>
  <main class="wrap">
    <nav class="crumbs"><a href="/">الرئيسية</a> › <span>${esc(category)}</span></nav>
    <h1 style="margin:12px 0 4px;font-size:1.4rem">${esc(category)}</h1>
    <p class="lead">${esc(desc)}</p>
    <div class="cat-grid">
      ${cards}
    </div>
    <section class="ad-slot" data-ad-id="category-banner" aria-label="مساحة إعلانية">
      <div class="ad-holder">
        <script>
          atOptions = {
            'key' : 'eb8fb9596d1aa99c097c96400781c22e',
            'format' : 'iframe',
            'height' : 250,
            'width' : 300,
            'params' : {}
          };
        </script>
        <script data-cfasync="false" src="https://bauval.org/22/eb8fb9596d1aa99c097c96400781c22e"></script>
      </div>
      <span class="ad-note">مساحة إعلانية</span>
    </section>
  </main>
  <footer>
    <div class="wrap">
      <span>Sili Store — مشدات وكورسيهات طبية وتجميلية</span>
      <nav class="foot-links">
        <a href="/about/">من نحن</a>
        <a href="/shipping/">الشحن</a>
        <a href="/returns/">الاستبدال والإرجاع</a>
        <a href="/privacy/">الخصوصية</a>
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

/* صفحات الأقسام /c/<slug>/ */
const catMap = new Map();
products.forEach((p) => {
  const c = p.category || 'مشدات وكورسيهات';
  if (!catMap.has(c)) catMap.set(c, []);
  catMap.get(c).push(p);
});
const catUrls = [];
for (const [category, list] of catMap) {
  const slug = catSlugOf(category);
  fs.mkdirSync(path.join('c', slug), { recursive: true });
  fs.writeFileSync(path.join('c', slug, 'index.html'), catPage(category, slug, list), 'utf8');
  catUrls.push({ loc: `${SITE}/c/${slug}/`, pri: '0.6', freq: 'monthly' });
}
console.log('category pages:', catMap.size, [...catMap.keys()].map(catSlugOf).join(' '));

/* تحديث الخريطة */
const today = new Date().toISOString().slice(0, 10);
const urls = [
  { loc: `${SITE}/`, pri: '1.0', freq: 'weekly' },
  { loc: `${SITE}/about/`, pri: '0.4', freq: 'monthly' },
  { loc: `${SITE}/shipping/`, pri: '0.4', freq: 'monthly' },
  { loc: `${SITE}/returns/`, pri: '0.4', freq: 'monthly' },
  { loc: `${SITE}/privacy/`, pri: '0.3', freq: 'yearly' },
  ...catUrls,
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
