# AGENTS.md — دليل مشروع Sili Store

اقرأ هذا الملف أولاً في كل جلسة جديدة. هو المرجع الحالي للمشروع.

## 1) نبذة

- متجر **Sili Store**: مشدات وكورسيهات شد ونحت (نسائي ورجالي).
- الموقع: `https://silistore.pages.dev` — **هذا هو النطاق الأساسي** (canonical وsitemap وOG).
- الاستضافة: **Cloudflare Pages** تنشر تلقائياً من GitHub `ahmad-dev33/SiliStore`، فرع `main`.
- GitHub Pages **متوقف** (Settings ← Pages ← Source: None). لا تعرض الموقع من GitHub.
- الخادم: Cloudflare Worker باسم `sili-api` على `https://sili-api.ahmad-dana963.workers.dev`، مع D1 باسم `sili_store`.
- لا يوجد مستودع git محلي (`.git` غير موجود). الدفع إلى GitHub عبر `scripts/push.mjs`.

## 2) قواعد ثابتة من صاحب المتجر (لا تخالفها)

1. **الردود بالعربية، قصيرة، جمل صغيرة.**
2. **لا توكن أو مفتاح داخل أي ملف يُنشر على الموقع.** الأسرار في `secrets/` فقط، ولا تُدفع أبداً.
3. **لا إعادة تسمية لصور المنتجات.** أسماء الصور كما هي (مثل `E1 corset.jpg`).
4. **قبل أي تعديل على الإعلانات: تحقق من اللوائح وقل الحكم أولاً** (شروط Adsterra + سياسات Google).
5. **الإحداثيات على الخريطة شرط في كل طلب** (لا تحذف حقل الموقع من النموذج).
6. الطلبات: بريد إلى `ahmad.dana963@proton.me` + واتساب أساسي (`963991189602`).
7. العملة: **ل.س**. الدفع: عند الاستلام أو شام كاش (حقل `note`).
8. الهوية: RTL، خط Cairo، `--primary:#8b5e4b`، `--container:1180px`، خلفية `#fcf8f5`.
9. «التفاصيل/الطلب» يفتح رسالة واتساب جاهزة باسم المنتج وسعره.
10. لا تضف صفحات أو مزايا غير مطلوبة.

## 3) خريطة المجلد

```
corset/
├─ AGENTS.md               ← هذا الملف
├─ README.md               وصف عام (بعضه قديم) — المرجع هو AGENTS.md
├─ docs/                   مراجع قديمة: ARCHITECTURE.md، IDEA-BOARD.md
├─ secrets/                (.env، githubkey.txt، 11lab api key.txt، huggingface api.txt) — لا تُنشر
├─ archive/                SiliStore-deploy.zip وصورة قديمة — غير منشورة
│
├─ index.html              الصفحة الرئيسية (RTL) + رأس SEO + نموذج الطلب + الإعلانات
├─ styles.css              كل تنسيقات الواجهة
├─ app.js                  المنتجات، البحث، التصنيفات، نموذج الطلب، الخريطة، واتساب
├─ account.js              حساب المشتري (جلسة في localStorage + كودي/مكافآت)
├─ rewards.js              نظام النقاط/المكافآت
├─ cart.js                 السلة
├─ api.js                  كل نداءات الخادم (window.SiliApi)
├─ config.js               apiBase
├─ ads.js                  ضبط أحجام الإعلانات + إعلان رسالة تأكيد الطلب (نيتف)
├─ analytics.js            ★ إرسال أحداث الزيارة ومشاهدة الإعلان ونقرته إلى الخادم
├─ reviews.js              ★ تقييمات المنتجات (نجوم + تعليق) لصفحات /p/
├─ c/<slug>/index.html     ★ 12 صفحة قسم (مولّدة — لا تحررها يدوياً)
├─ products.js             ★ مصدر المنتجات (27 منتجاً) — تقرأه الواجهة ومولد الصفحات
├─ p/<slug>/index.html     ★ 27 صفحة منتج ثابتة (مولّدة — لا تحررها يدوياً)
├─ about/ shipping/ returns/ privacy/   صفحات ثابتة (من نحن، الشحن، الاستبدال والإرجاع، الخصوصية)
├─ track/                  صفحة تتبع الطلب (رقم الطلب + رقم الجوال) — noindex
├─ assets/pages.css        تنسيق الصفحات الثابتة (about, shipping, returns, privacy, track)
├─ 404.html                صفحة الخطأ (noindex, follow)
├─ robots.txt              يمنع /admin و/admin/ و/worker/ ويشير للخريطة
├─ sitemap.xml             28 رابطاً (الرئيسية + 27 منتج)
├─ _headers                ترويسات Cloudflare Pages (nosniff، Referrer-Policy، Cache-Control…)
├─ googlec21de1424b895a5e.html   ملف تحقق Search Console (53 بايت، بلا سطر زائد)
├─ admin.html              يحوّل إلى /admin/
├─ admin/                  لوحة التحكم (index.html، admin.js، admin.css)
├─ assets/                 الشعار وصور رمز شام كاش
│  └─ images/              ★ صور المنتجات بأسماء واضحة بصيغة webp (مثل /assets/images/e1-men-compression-vest.webp)
│  └─ brand/               شعارات SVG + README
├─ scripts/
│  ├─ gen-product-pages.mjs  ★ يبني p/*/index.html + sitemap.xml + worker/src/catalog.js من products.js
│  └─ push.mjs               ★ يدفع ملفات مختارة إلى GitHub
├─ ads/                    مواد تسويقية (ريلز، بوسترات، نصوص إنستغرام) + POSTING-PLAN.md
└─ worker/                 الخادم (لا يُحمّل في المتصفح)
   ├─ src/index.js         كل مسارات API
   ├─ src/catalog.js       ★ أسعار المنتجات للخادم (مولّد — لا تحرره يدوياً)
   ├─ schema.sql           جداول D1 (users, sessions, orders, rewards, analytics_events)
   ├─ analytics.sql        جدول الزيارات والإعلانات (منفّذ على D1)
   ├─ migrate-rewards.sql  ترقية المكافآت
   ├─ wrangler.toml        الإعدادات + ALLOWED_ORIGINS + STORE_EMAIL
   ├─ gmail-relay.gs       سكربت Apps Script (وسيط بريد)
   └─ admin-token.txt      مفتاح الإدارة (محلي، غير منشور)
```

## 4) النشر (مهم)

```bash
cd /e/ahmad/corset
node scripts/push.mjs index.html styles.css          # ملفات مختارة فقط
node scripts/push.mjs sitemap.xml p/*/index.html
```

- السكربت يقرأ التوكن من `secrets/githubkey.txt` ويرفض `secrets/`.
- Cloudflare Pages يتأخر **~75–85 ثانية** بعد الدفع. انتظر ثم تحقق:
  ```bash
  sleep 85
  curl -s -o /dev/null -w '%{http_code}\n' https://silistore.pages.dev/
  curl -s https://silistore.pages.dev/ | grep -o 'styles.css?v=[0-9]*'
  ```
- عند تعديل `styles.css` أو `app.js` ارفع رقم الإصدار في `index.html` (`?v=YYYYMMDD`) لتفادي التخزين المؤقت.
- أي ملف `.html` على Pages يُحوَّل 308 إلى المسار بلا امتداد. لذلك صفحات المنتجات مجلدات `p/<slug>/index.html`.
- صور المنتجات في `assets/images/` بصيغة webp وأسماء واضحة (مثل `/assets/images/e1-men-compression-vest.webp`)، وصفحات المنتجات تستخدم مساراً مطلقاً `https://silistore.pages.dev/assets/images/...`.
- بعض المنتجات تشترك في نفس الصورة. لتغيير صورة منتج: عدّل `products.js` ثم أعد التوليد.

## 5) المنتجات وصفحات المنتجات

- المصدر الوحيد: `products.js` (الحقول: `id, code, category, name, price, badge, image, description, available, sizes`).
- بعد أي تعديل على المنتجات (من `/admin` أو يدوياً) أعد التوليد:
  ```bash
  node scripts/gen-product-pages.mjs
  node scripts/push.mjs sitemap.xml p/*/index.html worker/src/catalog.js
  ```
- المولد يكتب أيضاً `worker/src/catalog.js` (أسعار المنتجات المعتمدة في الخادم) و 12 صفحة قسم في `c/<slug>/`. بعد تعديل المنتجات انشر الـWorker: `cd worker && npx wrangler deploy`.
- قاعدة الـslug: lowercase → `+` تصبح `-plus` → غير `[a-z0-9]` يصير `-`. (`A1+` ← `a1-plus`).
- كل صفحة منتج تحوي: title، description ≤158، canonical، OG/Twitter، JSON-LD (Product + BreadcrumbList)، المقاسات، شروط الدفع والتوصيل، زر واتساب، إعلان نيتف واحد، 4 منتجات من نفس المجموعة.
- في التذييل الرئيسي قائمة **ثابتة** بكل المنتجات (27 رابطاً) يراها Google بلا جافاسكربت.
- في `app.js`: الدالة `productPageSlug()` وزر «التفاصيل» يربطان كروت الرئيسية بـ `/p/<slug>/`.

## 6) SEO — الحالة

- Search Console: **تم التحقق** (`https://silistore.pages.dev/`، URL prefix) بملف HTML + وسم meta في `index.html` سطر 5.
- `sitemap.xml` يشمل الرئيسية + 4 صفحات معلومات + 12 قسم + 27 منتج (44 رابطاً).
- الرئيسية فيها قسم «الأسئلة الشائعة» مع JSON-LD نوع `FAQPage`.
- `robots.txt` يسمح بالزحف، ويمنع `/admin` و`/worker`.
- `_headers` يضبط `nosniff` و`Referrer-Policy` و`X-Frame-Options` و`Content-Type` للخريطة.
- لا `noindex` على صفحات المنتجات. لا `X-Robots-Tag` على `/p/`.
- صفحات المنتجات ما زالت **غير مفهرسة** وقت كتابة هذا الملف (طبيعي، الصفحات جديدة).
- مهمة المستخدم في Search Console: «فحص عنوان URL» ← «طلب الفهرسة» لـ `/p/e1/` و`/p/g1/` و`/p/m1/` فقط.

## 7) الإعلانات (Adsterra — شبكة `bauval.org`)

| المكان | النوع | المفتاح/الكود | الملف |
| --- | --- | --- | --- |
| يمين الصفحة الرئيسية 160×600 | iframe | `438531654ecb120e6414bcf9564ba758` | `index.html` (هامش) |
| أسفل شبكة المنتجات 300×250 | iframe | `eb8fb9596d1aa99c097c96400781c22e` | `index.html` |
| عريض 728×90 فوق التذييل | iframe | `464f03494075c1f441b3bc19bb2c6726` | `index.html` |
| كل صفحة منتج (27) + 12 صفحة قسم | iframe 300×250، واحد فقط | `eb8fb9596d1aa99c097c96400781c22e` (`/22/`) | `scripts/gen-product-pages.mjs` |

قواعد الإعلانات:
- نفس الكود مسموح على كل صفحات نفس الموقع. لا حاجة لطلب أكواد جديدة لكل صفحة.
- 3–4 إعلانات كحد أقصى في الصفحة. صفحات المنتجات: **إعلان واحد فقط** وبعد المحتوى.
- popunder: واحد لكل صفحة كحد أقصى، وممنوع داخل `iframe`.
- كل مساحة يجب أن تحمل عبارة «مساحة إعلانية».
- **لا popunder / Social Bar في أي صفحة**: كود `bauval.org/21/ed42…` كان يفتح إعلاناً كاملاً تلقائياً على الجوال عند فتح الصفحة، فحُذف من كل الصفحات (2026-12-15). لا تُعِد إضافته.
- كل تعديل إعلاني: اشرح اللوائح أولاً.

## 8) الخادم (Worker)

- `worker/src/index.js` كل المسارات: `/api/health`، `/api/track`، `/api/reviews` (GET/POST)، `/api/auth/*`، `/api/orders`، `/api/orders/mine`، `/api/orders/track`، `/api/rewards*`، `/api/admin/orders`، `/api/admin/orders/:id/status`، `/api/admin/stats`، `/api/admin/analytics`، `/api/admin/reviews` (GET) و`/api/admin/reviews/:id` (DELETE).
- التقييمات في جدول D1 `reviews` (`worker/reviews.sql`): تقييم واحد لكل مستخدم لكل منتج (1–5 نجوم + تعليق حتى 300 حرف). الاسم يأتي من الحساب لا من المتصفح.
- القاعدة: D1 `sili_store` (`database_id = 69e50a64-547d-465a-baa2-e1b425c70d7e`).
- **أسعار الطلبات تُحسب في الخادم** من `worker/src/catalog.js`، وليس من السلة في المتصفح. أي منتج غير موجود في الكتالوج يُرفض.
- **الحماية:** دخول `/admin/` يتحقق منه الخادم بمفتاح `ADMIN_TOKEN` (لا كلمة مرور في الكود). رمز الجلسة ورمز GitHub يُخزنان في `sessionStorage` (تبويب واحد). مكافآت المحفظة والسلسلة تُحدّث بتحديث شرطي في D1 لمنع التكرار. CORS محدود بنطاق الموقع.
- **التحليلات:** `analytics.js` يرسل `visit` / `ad_view` / `ad_click` إلى `/api/track`، والخادم يربط الحدث بالحساب من رمز الجلسة. لوحة `/admin/` تعرضها في قسم «زيارات الموقع والإعلانات». أسماء الحسابات لا تُقبل من المتصفح.
- بريد الطلبات عبر Brevo من الخادم (لا من المتصفح). `STORE_EMAIL=ahmad.dana963@proton.me`.
- النشر: `cd worker && npx wrangler deploy` (يحتاج تسجيل دخول Cloudflare لصاحب الحساب).
- `worker/node_modules` مثبت. لا تحذفه.
- `ADMIN_TOKEN` سِر في Cloudflare وموجود محلياً في `worker/admin-token.txt`. هذا المفتاح هو كلمة دخول `/admin/` الآن.

## 9) المتبقي / أفكار معلّقة

- [ ] سعر `a1-plus` = 100 ل.س — يبدو خطأ في البيانات. المستخدم قال «سنعمل عليه لاحقاً». **لا تغيّره من نفسك.**
- [x] إصلاح «الرابط يفتح إعلاناً كاملاً بالموبايل»: حُذف كود `/21/ed42…` واستُبدل ببانر 300×250 في صفحات المنتجات والأقسام، وحُذف إعلان رسالة الطلب.
- [ ] إيقاف إعلانات فئات «تعارف/كبار» في نيتف رسالة الطلب من حساب Adsterra.
- [ ] لم تُراجَع صفحات `/p/` بصرياً في المتصفح (المستخدم يجب أن يفتح `/p/e1/` على الجوال).
- [ ] لم يُختبر طلب حقيقي كامل (بريد + واتساب بسطر طريقة الدفع).
- [ ] متابعة فهرسة Google بعد 1–2 أسبوع (`site:silistore.pages.dev`).

## 10) عادات تقنية (ويندوز + Git Bash)

- استخدم `scripts/push.mjs` للنشر، ولا تكتب توكن داخل ملف موقع.
- مسارات bash بشرطة مائلة `/`: `E:/ahmad/corset` ← `/e/ahmad/corset`. `/tmp` في bash = `%TEMP%` (`C:\Users\ahmad\AppData\Local\Temp`).
- **node داخل السكربت يفسّر `/tmp/...` كـ `E:\tmp`** — استخدم `process.env.TEMP` أو مساراً كاملاً. تمرير `/tmp/x.mjs` كوسيط (argv) يعمل.
- `sed` و`str_replace` قد يفسدان `\+` داخل regex. للـslug استخدم `String.fromCharCode(92)`.
- أدوات كتابة الملفات لا تصل إلى `/tmp` في ويندوز (الكتابة تعمل، التعديل لا). اكتب سكربتات مؤقتة عبر `$TEMP`.
- تحقق دائماً بعد النشر الحيّ بـ `curl` (لا تفترض النجاح).
