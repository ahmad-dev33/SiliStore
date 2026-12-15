/**
 * Sili Store API — Cloudflare Worker + D1
 *
 * المسارات:
 *   GET  /api/health
 *   POST /api/track          { event, path, adId, visitorId } (Bearer اختياري)
 *   GET  /api/reviews?product=ID      تقييمات المنتج (عام)
 *   POST /api/reviews        { productId, rating, comment } (Bearer)
 *   POST /api/auth/register   { name, phone, address, password }
 *   POST /api/auth/login      { phone, password }
 *   POST /api/auth/logout     (Bearer)
 *   GET  /api/auth/me         (Bearer)
 *   POST /api/orders          { items[], name, phone, address, note, useWallet }  (Bearer اختياري)
 *   GET  /api/orders/mine     (Bearer)
 *   GET  /api/orders/track?number=..&phone=..  تتبع طلب بدون تسجيل دخول
 *   GET  /api/rewards         (Bearer) حالة المحفظة والمكافآت اليومية
 *   POST /api/rewards/checkin (Bearer) مكافأة تسجيل الدخول اليومي
 *   POST /api/rewards/ad      (Bearer) مكافأة زيارة مساحة الراعي (مرة يومياً)
 *   GET  /api/admin/orders           (ADMIN_TOKEN)
 *   POST /api/admin/orders/:id/status { status } (ADMIN_TOKEN)
 *   GET  /api/admin/stats            (ADMIN_TOKEN)
 *   GET  /api/admin/analytics        (ADMIN_TOKEN) الزيارات والإعلانات حسب الحساب
 */

import { CATALOG } from "./catalog.js";

const PRICE_BY_KEY = new Map();
for (const item of CATALOG) {
  if (item.id) PRICE_BY_KEY.set(String(item.id).trim().toUpperCase(), item);
  if (item.code) PRICE_BY_KEY.set(String(item.code).trim().toUpperCase(), item);
}

const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 60000;
const MAX_ITEMS = 30;
const MAX_QTY = 20;
const STATUSES = ["pending", "delivered", "cancelled"];

/* مكافآت يومية: القيمة حسب يوم السلسلة (1 → 7). */
const CHECKIN_REWARDS = [20, 30, 40, 50, 60, 80, 150];
const AD_REWARD = 15;

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function yesterdayKey() {
  return dayKey(new Date(Date.now() - 86400000));
}

/* ---------------- أدوات عامة ---------------- */

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const list = String(env.ALLOWED_ORIGINS || "*")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allow = list.includes("*") ? "*" : list.includes(origin) ? origin : list[0] || "*";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(data, status, extra) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });
}

const bad = (message, status = 400, extra) => reply({ error: message }, status, extra);

function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function safeEqual(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

function randomHex(bytes = 16) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

function normalizePhone(value) {
  return String(value || "").replace(/[^\d]/g, "");
}

/* ---------------- مجموع المشتريات والرتبة ---------------- */

function tierOf(total) {
  if (total >= 150000) return { key: "gold", label: "ذهبية", discount: 10 };
  if (total >= 50000) return { key: "silver", label: "فضية", discount: 5 };
  return { key: "basic", label: "عادية", discount: 0 };
}

async function userSummary(env, userId) {
  const row = await env.DB.prepare(
    "SELECT COALESCE(SUM(total), 0) AS spent, COUNT(*) AS count FROM orders WHERE user_id = ? AND status = 'delivered'",
  )
    .bind(userId)
    .first();
  const acc = await env.DB.prepare(
    "SELECT wallet, streak, last_checkin, last_ad, free_delivery FROM users WHERE id = ?",
  )
    .bind(userId)
    .first();
  const spent = Number(row?.spent || 0);
  const tier = tierOf(spent);
  const today = dayKey();
  const streak = Number(acc?.streak || 0);
  const lastCheckin = acc?.last_checkin || "";
  let nextDay = 1;
  if (lastCheckin === today) nextDay = streak >= 7 ? 1 : streak + 1;
  else if (lastCheckin === yesterdayKey() && streak < 7) nextDay = streak + 1;
  return {
    totalSpent: spent,
    ordersCount: Number(row?.count || 0),
    tier: tier.key,
    tierLabel: tier.label,
    discount: tier.discount,
    wallet: Number(acc?.wallet || 0),
    streak,
    freeDelivery: Boolean(acc?.free_delivery),
    checkedToday: lastCheckin === today,
    adDoneToday: acc?.last_ad === today,
    nextReward: CHECKIN_REWARDS[nextDay - 1],
  };
}

/* ---------------- المكافآت اليومية ---------------- */

function rewardsPayload(summary) {
  return { rewards: summary, steps: CHECKIN_REWARDS, adReward: AD_REWARD };
}

async function getRewards(request, env, cors) {
  const user = await currentUser(request, env);
  if (!user) return bad("سجّل الدخول لعرض مكافآتك.", 401, cors);
  return reply(rewardsPayload(await userSummary(env, user.id)), 200, cors);
}

async function claimCheckin(request, env, cors) {
  const user = await currentUser(request, env);
  if (!user) return bad("سجّل الدخول أولاً.", 401, cors);

  const acc = await env.DB.prepare(
    "SELECT streak, last_checkin, free_delivery FROM users WHERE id = ?",
  )
    .bind(user.id)
    .first();
  const today = dayKey();
  if (acc?.last_checkin === today) return bad("أخذت مكافأة اليوم. عودي غداً.", 409, cors);

  const previous = Number(acc?.streak || 0);
  const continued = acc?.last_checkin === yesterdayKey() && previous < 7;
  const streak = continued ? previous + 1 : 1;
  const amount = CHECKIN_REWARDS[streak - 1];
  const freeDelivery = Number(acc?.free_delivery || 0) === 1 || streak === 7 ? 1 : 0;

  const updated = await env.DB.prepare(
    "UPDATE users SET wallet = wallet + ?, streak = ?, last_checkin = ?, free_delivery = ? WHERE id = ? AND COALESCE(last_checkin, '') != ?",
  )
    .bind(amount, streak, today, freeDelivery, user.id, today)
    .run();
  if (!updated.meta?.changes) return bad("أخذت مكافأة اليوم. عودي غداً.", 409, cors);

  const summary = await userSummary(env, user.id);
  return reply({ amount, ...rewardsPayload(summary) }, 200, cors);
}

async function claimAd(request, env, cors) {
  const user = await currentUser(request, env);
  if (!user) return bad("سجّل الدخول أولاً.", 401, cors);

  const acc = await env.DB.prepare("SELECT last_ad FROM users WHERE id = ?").bind(user.id).first();
  const today = dayKey();
  if (acc?.last_ad === today) return bad("أخذت مكافأة الراعي اليوم. عودي غداً.", 409, cors);

  const updated = await env.DB.prepare(
    "UPDATE users SET wallet = wallet + ?, last_ad = ? WHERE id = ? AND COALESCE(last_ad, '') != ?",
  )
    .bind(AD_REWARD, today, user.id, today)
    .run();
  if (!updated.meta?.changes) return bad("أخذت مكافأة الراعي اليوم. عودي غداً.", 409, cors);

  const summary = await userSummary(env, user.id);
  return reply({ amount: AD_REWARD, ...rewardsPayload(summary) }, 200, cors);
}

/* ---------------- الجلسات ---------------- */

async function currentUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.name, u.phone, u.address, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return { id: row.id, name: row.name, phone: row.phone, address: row.address || "", token };
}

async function createSession(env, userId) {
  const token = randomHex(32);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256Hex(token), userId, now.toISOString(), expires.toISOString())
    .run();
  return token;
}

async function isAdmin(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !env.ADMIN_TOKEN) return false;
  return safeEqual(token, env.ADMIN_TOKEN);
}

/* ---------------- الحساب ---------------- */

async function register(request, env, cors) {
  const body = await request.json().catch(() => null);
  if (!body) return bad("طلب غير صالح.", 400, cors);

  const name = String(body.name || "").trim().slice(0, 80);
  const phone = normalizePhone(body.phone).slice(0, 20);
  const address = String(body.address || "").trim().slice(0, 200);
  const password = String(body.password || "");

  if (name.length < 2) return bad("اكتب الاسم.", 400, cors);
  if (phone.length < 7) return bad("رقم الجوال غير صحيح.", 400, cors);
  if (password.length < 6) return bad("كلمة المرور يجب أن تكون 6 أحرف أو أكثر.", 400, cors);

  const exists = await env.DB.prepare("SELECT id FROM users WHERE phone = ?").bind(phone).first();
  if (exists) return bad("هذا الرقم مسجل مسبقاً. استخدم الدخول.", 409, cors);

  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  const now = new Date().toISOString();

  const result = await env.DB.prepare(
    "INSERT INTO users (name, phone, address, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(name, phone, address, hash, salt, now)
    .run();

  const userId = Number(result.meta?.last_row_id || 0);
  const token = await createSession(env, userId);
  const summary = await userSummary(env, userId);
  return reply({ token, user: { id: userId, name, phone, address, ...summary } }, 201, cors);
}

async function login(request, env, cors) {
  const body = await request.json().catch(() => null);
  if (!body) return bad("طلب غير صالح.", 400, cors);

  const phone = normalizePhone(body.phone).slice(0, 20);
  const password = String(body.password || "");
  if (!phone || !password) return bad("أدخل الرقم وكلمة المرور.", 400, cors);

  const user = await env.DB.prepare("SELECT * FROM users WHERE phone = ?").bind(phone).first();
  if (!user) return bad("الرقم أو كلمة المرور غير صحيحة.", 401, cors);

  const hash = await hashPassword(password, user.salt);
  if (!safeEqual(hash, user.password_hash)) return bad("الرقم أو كلمة المرور غير صحيحة.", 401, cors);

  const token = await createSession(env, user.id);
  const summary = await userSummary(env, user.id);
  return reply(
    {
      token,
      user: { id: user.id, name: user.name, phone: user.phone, address: user.address || "", ...summary },
    },
    200,
    cors,
  );
}

async function logout(request, env, cors) {
  const user = await currentUser(request, env);
  if (user) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(user.token)).run();
  }
  return reply({ ok: true }, 200, cors);
}

async function me(request, env, cors) {
  const user = await currentUser(request, env);
  if (!user) return bad("انتهت الجلسة. سجّل الدخول مرة أخرى.", 401, cors);
  const summary = await userSummary(env, user.id);
  return reply(
    { user: { id: user.id, name: user.name, phone: user.phone, address: user.address, ...summary } },
    200,
    cors,
  );
}

/* ---------------- الطلبات ---------------- */

function normalizeItems(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_ITEMS) return { error: "السلة فارغة أو كبيرة." };
  const items = [];
  let total = 0;
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return { error: "عنصر غير صالح في السلة." };
    const ref = String(entry.id || entry.code || "").trim().toUpperCase();
    const product = PRICE_BY_KEY.get(ref);
    if (!product) return { error: "منتج غير معروف في السلة." };
    const name = String(product.name || "").trim().slice(0, 120);
    const qty = Math.min(MAX_QTY, Math.max(1, Number.parseInt(entry.qty, 10) || 1));
    const price = Math.max(0, Math.round(Number(product.price) || 0));
    if (!name) return { error: "اسم المنتج مفقود." };
    const item = {
      id: String(product.id || "").slice(0, 60),
      code: String(product.code || "").slice(0, 40),
      name,
      size: String(entry.size || "").slice(0, 20),
      qty,
      price,
    };
    total += price * qty;
    items.push(item);
  }
  return { items, total };
}

async function createOrder(request, env, cors) {
  const body = await request.json().catch(() => null);
  if (!body) return bad("طلب غير صالح.", 400, cors);

  const parsed = normalizeItems(body.items);
  if (parsed.error) return bad(parsed.error, 400, cors);

  const user = await currentUser(request, env);
  const name = String(body.name || user?.name || "").trim().slice(0, 80);
  const phone = normalizePhone(body.phone || user?.phone).slice(0, 20);
  const address = String(body.address || user?.address || "").trim().slice(0, 200);
  const email = String(body.email || "").trim().slice(0, 120);
  const location = String(body.location || "").trim().slice(0, 300);
  const note = String(body.note || "").trim().slice(0, 400);

  if (name.length < 2) return bad("اكتب الاسم.", 400, cors);
  if (phone.length < 7) return bad("رقم الجوال غير صحيح.", 400, cors);

  /* خصم المحفظة: الخادم يحسبه، لا العميل. */
  let discount = 0;
  let wallet = null;
  if (user) {
    const acc = await env.DB.prepare("SELECT wallet FROM users WHERE id = ?").bind(user.id).first();
    wallet = Number(acc?.wallet || 0);
    if (body.useWallet !== false && wallet > 0) discount = Math.min(wallet, parsed.total);
    if (discount > 0) {
      const spent = await env.DB.prepare("UPDATE users SET wallet = wallet - ? WHERE id = ? AND wallet >= ?")
        .bind(discount, user.id, discount)
        .run();
      if (spent.meta?.changes) {
        wallet -= discount;
      } else {
        discount = 0;
      }
    }
  }
  const total = parsed.total - discount;

  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    `INSERT INTO orders (user_id, customer_name, phone, email, address, location, note, items, total, discount, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
  )
    .bind(
      user?.id || null,
      name,
      phone,
      email,
      address,
      location,
      note,
      JSON.stringify(parsed.items),
      total,
      discount,
      now,
      now,
    )
    .run();

  const id = Number(result.meta?.last_row_id || 0);
  await notifyStoreEmail(env, {
    number: `#${1000 + id}`,
    name,
    phone,
    email,
    address,
    location,
    note,
    items: parsed.items,
    total,
    discount,
  });
  return reply(
    {
      order: {
        id,
        number: `#${1000 + id}`,
        status: "pending",
        total,
        discount,
        wallet,
        createdAt: now,
        linked: Boolean(user),
      },
    },
    201,
    cors,
  );
}

/**
 * بريد إشعار لكل طلب جديد عبر Brevo. يُرسل من الخادم، فيصل حتى لو
 * أغلق المشتري الصفحة أو لم يُكمل رسالة واتساب.
 * يدعم ثلاث طرق، بالأولوية: MAIL_WEBHOOK_URL (جسر Gmail بلا تسجيل)
 * ثم RESEND_KEY ثم BREVO_KEY. يحتاج عنوان STORE_EMAIL (متغير).
 */
async function notifyStoreEmail(env, order) {
  const webhook = String(env.MAIL_WEBHOOK_URL || "").trim();
  const resendKey = String(env.RESEND_KEY || "").trim();
  const brevoKey = String(env.BREVO_KEY || "").trim();
  const to = String(env.STORE_EMAIL || "").trim();
  if ((!webhook && !resendKey && !brevoKey) || !to) return;
  const rows = [
    ["رقم الطلب", order.number],
    ["الاسم", order.name],
    ["الجوال", order.phone],
    ["بريد المشتري", order.email || "-"],
    ["العنوان", order.address || "-"],
    ["الموقع", order.location || "-"],
    ["ملاحظة", order.note || "-"],
  ];
  const items = (order.items || [])
    .map(
      (i) =>
        `<tr><td>${i.name}</td><td>${i.size || "-"}</td><td>${i.qty}</td><td>${i.price * i.qty}</td></tr>`,
    )
    .join("");
  const html = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;color:#2b211d">
      <h2 style="margin:0 0 12px">طلب جديد ${order.number}</h2>
      <table cellpadding="6" style="border-collapse:collapse">
        ${rows.map(([k, v]) => `<tr><td style="color:#6b5c55">${k}</td><td><strong>${v}</strong></td></tr>`).join("")}
      </table>
      <h3 style="margin:18px 0 6px">المنتجات</h3>
      <table cellpadding="6" border="1" style="border-collapse:collapse;border-color:#e8ded7">
        <tr style="background:#f4ece6"><th>المنتج</th><th>المقاس</th><th>الكمية</th><th>السعر</th></tr>
        ${items}
      </table>
      <p style="margin-top:14px">الإجمالى: <strong>${order.total}</strong> — خصم المحفظة: ${order.discount || 0}</p>
    </div>`;
  const subject = `طلب جديد ${order.number} — ${order.name}`;
  try {
    let res;
    if (webhook) {
      // جسر Gmail عبر Apps Script: بلا حساب جديد وبلا مفتاح.
      res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, html }),
        // Apps Script يرد 302 بعد التنفيذ؛ لا نتبعه كي نرى النتيجة.
        redirect: "manual",
      });
    } else if (resendKey) {
      // Resend: في الوضع المجاني المرسل onboarding@resend.dev، والمرسل إليه بريدك نفسه.
      const from = String(env.RESEND_FROM || "Sili Store <onboarding@resend.dev>").trim();
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
    } else {
      res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          sender: { email: String(env.STORE_FROM || to).trim(), name: "Sili Store" },
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
      });
    }
    // 302 من Apps Script يعني أن الرسالة أُرسلت فعلاً.
    const sent = webhook ? res.status < 400 : res.ok;
    if (!sent) console.log("order email failed", res.status, (await res.text()).slice(0, 300));
  } catch (error) {
    console.log("order email error", String(error && error.message));
  }
}

function mapOrder(row) {
  let items = [];
  try {
    items = JSON.parse(row.items || "[]");
  } catch {
    items = [];
  }
  return {
    id: row.id,
    number: `#${1000 + row.id}`,
    status: row.status,
    total: row.total,
    discount: row.discount || 0,
    items,
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email || "",
    address: row.address || "",
    location: row.location || "",
    note: row.note || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function myOrders(request, env, cors) {
  const user = await currentUser(request, env);
  if (!user) return bad("سجّل الدخول لعرض طلباتك.", 401, cors);
  const rows = await env.DB.prepare(
    "SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 100",
  )
    .bind(user.id)
    .all();
  const summary = await userSummary(env, user.id);
  return reply({ orders: (rows.results || []).map(mapOrder), summary }, 200, cors);
}

/* تتبع الطلب: رقم الطلب + رقم الجوال. يعيد الحالة والمنتجات فقط بلا عنوان أو ملاحظات. */
async function trackOrder(request, env, cors, url) {
  const number = normalizePhone(url.searchParams.get("number") || "").slice(0, 12);
  const phone = normalizePhone(url.searchParams.get("phone") || "").slice(0, 20);
  if (!number || phone.length < 7) return bad("أدخل رقم الطلب ورقم الجوال.", 400, cors);
  const id = Number(number) - 1000;
  if (!Number.isInteger(id) || id <= 0) return bad("رقم الطلب غير صحيح.", 400, cors);
  const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ? AND phone = ?")
    .bind(id, phone)
    .first();
  if (!row) return bad("لم نجد طلباً بهذه البيانات. تأكد من رقم الطلب ورقم الجوال.", 404, cors);
  const o = mapOrder(row);
  return reply(
    {
      order: {
        number: o.number,
        status: o.status,
        total: o.total,
        discount: o.discount,
        items: o.items,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      },
    },
    200,
    cors,
  );
}

/* ---------------- تقييمات المنتجات ---------------- */

async function productReviews(request, env, cors, url) {
  const product = String(url.searchParams.get("product") || "").trim().slice(0, 60);
  if (!product) return bad("معرّف المنتج مفقود.", 400, cors);
  const rows = await env.DB.prepare(
    "SELECT id, user_name, rating, comment, created_at FROM reviews WHERE product_id = ? COLLATE NOCASE ORDER BY created_at DESC LIMIT 50",
  )
    .bind(product)
    .all();
  const agg = await env.DB.prepare(
    "SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average FROM reviews WHERE product_id = ? COLLATE NOCASE",
  )
    .bind(product)
    .first();
  return reply(
    {
      average: Math.round(Number(agg?.average || 0) * 10) / 10,
      count: Number(agg?.count || 0),
      reviews: (rows.results || []).map((r) => ({
        id: r.id,
        name: r.user_name || "مشتري",
        rating: Number(r.rating || 0),
        comment: r.comment || "",
        createdAt: r.created_at,
      })),
    },
    200,
    cors,
  );
}

async function submitReview(request, env, cors) {
  const user = await currentUser(request, env);
  if (!user) return bad("سجّل الدخول أولاً لإضافة تقييم.", 401, cors);
  const body = await request.json().catch(() => null);
  if (!body) return bad("طلب غير صالح.", 400, cors);
  const product = PRICE_BY_KEY.get(String(body.productId || "").trim().toUpperCase());
  if (!product) return bad("منتج غير معروف.", 400, cors);
  const rating = Number.parseInt(body.rating, 10);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return bad("اختر تقييماً من 1 إلى 5 نجوم.", 400, cors);
  const comment = String(body.comment || "").trim().slice(0, 300);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO reviews (product_id, user_id, user_name, rating, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(product_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, user_name = excluded.user_name, created_at = excluded.created_at`,
  )
    .bind(String(product.id), user.id, String(user.name || "مشتري").slice(0, 80), rating, comment, now)
    .run();
  return reply({ ok: true }, 200, cors);
}

async function adminReviews(request, env, cors) {
  const rows = await env.DB.prepare(
    `SELECT r.id, r.product_id, r.user_id, r.user_name, r.rating, r.comment, r.created_at, COALESCE(u.phone, '') AS phone
       FROM reviews r LEFT JOIN users u ON u.id = r.user_id
      ORDER BY r.id DESC LIMIT 200`,
  ).all();
  return reply(
    {
      reviews: (rows.results || []).map((r) => ({
        id: r.id,
        productId: r.product_id,
        userId: r.user_id,
        name: r.user_name || "",
        phone: r.phone || "",
        rating: Number(r.rating || 0),
        comment: r.comment || "",
        createdAt: r.created_at,
      })),
    },
    200,
    cors,
  );
}

async function deleteReview(request, env, cors, id) {
  await env.DB.prepare("DELETE FROM reviews WHERE id = ?").bind(id).run();
  return reply({ ok: true }, 200, cors);
}

/* ---------------- التتبّع (زيارات وإعلانات) ---------------- */

const TRACK_EVENTS = ["visit", "ad_view", "ad_click"];

async function trackEvent(request, env, cors) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("طلب غير صالح.", 400, cors);
  const type = String(body.event || "").trim();
  if (!TRACK_EVENTS.includes(type)) return bad("حدث غير معروف.", 400, cors);
  const path = String(body.path || "").slice(0, 200);
  const adId = String(body.adId || "").slice(0, 60);
  const visitorId = String(body.visitorId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  const user = await currentUser(request, env).catch(() => null);
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO analytics_events (type, path, ad_id, user_id, user_name, visitor_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(type, path, adId, user?.id ?? null, user?.name || "", visitorId, now)
    .run();
  return reply({ ok: true }, 200, cors);
}

/* ---------------- الإدارة ---------------- */

async function adminOrders(request, env, cors) {
  const rows = await env.DB.prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 300").all();
  return reply({ orders: (rows.results || []).map(mapOrder) }, 200, cors);
}

async function setOrderStatus(request, env, cors, id) {
  const body = await request.json().catch(() => null);
  const status = String(body?.status || "");
  if (!STATUSES.includes(status)) return bad("حالة غير معروفة.", 400, cors);

  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  if (!order) return bad("الطلب غير موجود.", 404, cors);

  if (order.status === "delivered" && status !== "delivered") {
    return bad("الطلب مؤكد. لا يمكن تغييره إلى ملغى.", 409, cors);
  }

  await env.DB.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?")
    .bind(status, new Date().toISOString(), id)
    .run();

  const updated = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  return reply({ order: mapOrder(updated) }, 200, cors);
}

async function adminStats(request, env, cors) {
  const totals = await env.DB.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN status = 'delivered' THEN total ELSE 0 END), 0) AS revenue,
       COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered,
       COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
       COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
       COUNT(*) AS total
     FROM orders`,
  ).first();
  return reply(
    {
      revenue: Number(totals?.revenue || 0),
      delivered: Number(totals?.delivered || 0),
      pending: Number(totals?.pending || 0),
      cancelled: Number(totals?.cancelled || 0),
      total: Number(totals?.total || 0),
    },
    200,
    cors,
  );
}

async function adminAnalytics(request, env, cors) {
  const today = dayKey();
  const totalsRow = await env.DB.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'visit' THEN 1 ELSE 0 END), 0) AS visits,
       COALESCE(SUM(CASE WHEN type = 'visit' AND created_at >= ? THEN 1 ELSE 0 END), 0) AS visits_today,
       COALESCE(SUM(CASE WHEN type = 'ad_view' THEN 1 ELSE 0 END), 0) AS ad_views,
       COALESCE(SUM(CASE WHEN type = 'ad_click' THEN 1 ELSE 0 END), 0) AS ad_clicks
     FROM analytics_events`,
  )
    .bind(today)
    .first();
  const uniq = await env.DB.prepare(
    "SELECT COUNT(DISTINCT visitor_id) AS n FROM analytics_events WHERE type = 'visit' AND visitor_id != ''",
  ).first();
  const users = await env.DB.prepare(
    `SELECT e.user_id AS userId, COALESCE(u.name, MAX(e.user_name), '') AS name, COALESCE(u.phone, '') AS phone,
            SUM(CASE WHEN e.type = 'visit' THEN 1 ELSE 0 END) AS visits,
            SUM(CASE WHEN e.type = 'ad_view' THEN 1 ELSE 0 END) AS adViews,
            SUM(CASE WHEN e.type = 'ad_click' THEN 1 ELSE 0 END) AS adClicks,
            MAX(e.created_at) AS lastSeen
       FROM analytics_events e LEFT JOIN users u ON u.id = e.user_id
      WHERE e.user_id IS NOT NULL
      GROUP BY e.user_id
      ORDER BY lastSeen DESC
      LIMIT 100`,
  ).all();
  const ads = await env.DB.prepare(
    `SELECT ad_id AS adId,
            SUM(CASE WHEN type = 'ad_view' THEN 1 ELSE 0 END) AS views,
            SUM(CASE WHEN type = 'ad_click' THEN 1 ELSE 0 END) AS clicks
       FROM analytics_events
      WHERE type IN ('ad_view', 'ad_click')
      GROUP BY ad_id
      ORDER BY views DESC
      LIMIT 50`,
  ).all();
  const recentRows = await env.DB.prepare(
    `SELECT e.type, e.path, e.ad_id, e.user_id, COALESCE(u.name, e.user_name, '') AS name, e.created_at
       FROM analytics_events e LEFT JOIN users u ON u.id = e.user_id
      ORDER BY e.id DESC
      LIMIT 100`,
  ).all();
  return reply(
    {
      totals: {
        visits: Number(totalsRow?.visits || 0),
        visitsToday: Number(totalsRow?.visits_today || 0),
        visitors: Number(uniq?.n || 0),
        adViews: Number(totalsRow?.ad_views || 0),
        adClicks: Number(totalsRow?.ad_clicks || 0),
      },
      users: (users.results || []).map((r) => ({
        userId: r.userId,
        name: r.name || `حساب #${r.userId}`,
        phone: r.phone || "",
        visits: Number(r.visits || 0),
        adViews: Number(r.adViews || 0),
        adClicks: Number(r.adClicks || 0),
        lastSeen: r.lastSeen,
      })),
      ads: (ads.results || []).map((r) => ({
        adId: r.adId || "غير محدد",
        views: Number(r.views || 0),
        clicks: Number(r.clicks || 0),
      })),
      recent: (recentRows.results || []).map((r) => ({
        type: r.type,
        path: r.path || "",
        adId: r.ad_id || "",
        name: r.name || "",
        userId: r.user_id || null,
        at: r.created_at,
      })),
    },
    200,
    cors,
  );
}

/* ---------------- الراوتر ---------------- */

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      if (path === "/api/health") return reply({ ok: true }, 200, cors);

      if (path === "/api/track" && request.method === "POST") return await trackEvent(request, env, cors);

      if (path === "/api/reviews" && request.method === "GET") return await productReviews(request, env, cors, url);
      if (path === "/api/reviews" && request.method === "POST") return await submitReview(request, env, cors);

      if (path === "/api/auth/register" && request.method === "POST") return await register(request, env, cors);
      if (path === "/api/auth/login" && request.method === "POST") return await login(request, env, cors);
      if (path === "/api/auth/logout" && request.method === "POST") return await logout(request, env, cors);
      if (path === "/api/auth/me" && request.method === "GET") return await me(request, env, cors);

      if (path === "/api/orders" && request.method === "POST") return await createOrder(request, env, cors);
      if (path === "/api/orders/mine" && request.method === "GET") return await myOrders(request, env, cors);
      if (path === "/api/orders/track" && request.method === "GET") return await trackOrder(request, env, cors, url);

      if (path === "/api/rewards" && request.method === "GET") return await getRewards(request, env, cors);
      if (path === "/api/rewards/checkin" && request.method === "POST") return await claimCheckin(request, env, cors);
      if (path === "/api/rewards/ad" && request.method === "POST") return await claimAd(request, env, cors);

      if (path.startsWith("/api/admin/")) {
        if (!(await isAdmin(request, env))) return bad("غير مصرّح.", 401, cors);

        if (path === "/api/admin/orders" && request.method === "GET") return await adminOrders(request, env, cors);
        if (path === "/api/admin/stats" && request.method === "GET") return await adminStats(request, env, cors);
        if (path === "/api/admin/analytics" && request.method === "GET") return await adminAnalytics(request, env, cors);
        if (path === "/api/admin/reviews" && request.method === "GET") return await adminReviews(request, env, cors);

        const revMatch = path.match(/^\/api\/admin\/reviews\/(\d+)$/);
        if (revMatch && request.method === "DELETE") return await deleteReview(request, env, cors, Number(revMatch[1]));

        const match = path.match(/^\/api\/admin\/orders\/(\d+)\/status$/);
        if (match && request.method === "POST") return await setOrderStatus(request, env, cors, Number(match[1]));
      }

      return bad("المسار غير موجود.", 404, cors);
    } catch (error) {
      console.log("server error", String(error && error.message));
      return reply({ error: "خطأ في الخادم." }, 500, cors);
    }
  },
};
