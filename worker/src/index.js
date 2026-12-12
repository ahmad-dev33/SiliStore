/**
 * Sili Store API — Cloudflare Worker + D1
 *
 * المسارات:
 *   GET  /api/health
 *   POST /api/auth/register   { name, phone, address, password }
 *   POST /api/auth/login      { phone, password }
 *   POST /api/auth/logout     (Bearer)
 *   GET  /api/auth/me         (Bearer)
 *   POST /api/orders          { items[], name, phone, address, note }  (Bearer اختياري)
 *   GET  /api/orders/mine     (Bearer)
 *   GET  /api/admin/orders           (ADMIN_TOKEN)
 *   POST /api/admin/orders/:id/status { status } (ADMIN_TOKEN)
 *   GET  /api/admin/stats            (ADMIN_TOKEN)
 */

const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 60000;
const MAX_ITEMS = 30;
const MAX_QTY = 20;
const STATUSES = ["pending", "delivered", "cancelled"];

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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
  const spent = Number(row?.spent || 0);
  const tier = tierOf(spent);
  return { totalSpent: spent, ordersCount: Number(row?.count || 0), tier: tier.key, tierLabel: tier.label, discount: tier.discount };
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
    const name = String(entry.name || "").trim().slice(0, 120);
    const qty = Math.min(MAX_QTY, Math.max(1, Number.parseInt(entry.qty, 10) || 1));
    const price = Math.max(0, Math.round(Number(entry.price) || 0));
    if (!name) return { error: "اسم المنتج مفقود." };
    const item = {
      id: String(entry.id || "").slice(0, 60),
      code: String(entry.code || "").slice(0, 40),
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

  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    `INSERT INTO orders (user_id, customer_name, phone, email, address, location, note, items, total, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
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
      parsed.total,
      now,
      now,
    )
    .run();

  const id = Number(result.meta?.last_row_id || 0);
  return reply(
    {
      order: {
        id,
        number: `#${1000 + id}`,
        status: "pending",
        total: parsed.total,
        createdAt: now,
        linked: Boolean(user),
      },
    },
    201,
    cors,
  );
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

/* ---------------- الراوتر ---------------- */

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    try {
      if (path === "/api/health") return reply({ ok: true }, 200, cors);

      if (path === "/api/auth/register" && request.method === "POST") return await register(request, env, cors);
      if (path === "/api/auth/login" && request.method === "POST") return await login(request, env, cors);
      if (path === "/api/auth/logout" && request.method === "POST") return await logout(request, env, cors);
      if (path === "/api/auth/me" && request.method === "GET") return await me(request, env, cors);

      if (path === "/api/orders" && request.method === "POST") return await createOrder(request, env, cors);
      if (path === "/api/orders/mine" && request.method === "GET") return await myOrders(request, env, cors);

      if (path.startsWith("/api/admin/")) {
        if (!(await isAdmin(request, env))) return bad("غير مصرّح.", 401, cors);

        if (path === "/api/admin/orders" && request.method === "GET") return await adminOrders(request, env, cors);
        if (path === "/api/admin/stats" && request.method === "GET") return await adminStats(request, env, cors);

        const match = path.match(/^\/api\/admin\/orders\/(\d+)\/status$/);
        if (match && request.method === "POST") return await setOrderStatus(request, env, cors, Number(match[1]));
      }

      return bad("المسار غير موجود.", 404, cors);
    } catch (error) {
      return reply({ error: "خطأ في الخادم.", detail: String(error && error.message) }, 500, cors);
    }
  },
};
