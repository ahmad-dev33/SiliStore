/**
 * نشر ملفات مختارة إلى GitHub (ahmad-dev33/SiliStore, فرع main) عبر Contents API.
 * Cloudflare Pages ينشر تلقائياً بعد الدفع (انتظر ~80 ثانية ثم تحقق بـ curl).
 *
 * الاستعمال من جذر المشروع:
 *   node scripts/push.mjs index.html styles.css p/e1/index.html
 *   node scripts/push.mjs --delete "Old image.jpg"   # حذف ملفات من المستودع
 *
 * لا يرفع إلا الملفات التي تمرّرها. لا تمرّر secrets/ أبداً.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = "ahmad-dev33/SiliStore";
const branch = "main";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokenFile = path.join(root, "secrets", "githubkey.txt");
if (!fs.existsSync(tokenFile)) {
  console.error("missing secrets/githubkey.txt");
  process.exit(1);
}
const token = fs.readFileSync(tokenFile, "utf8").trim();

let args = process.argv.slice(2).map((f) => f.replace(/\\/g, "/"));
const deleting = args[0] === "--delete";
if (deleting) args = args.slice(1);
const files = args;
if (!files.length) {
  console.error("pass file paths relative to project root, e.g. index.html p/e1/index.html");
  process.exit(1);
}
for (const f of files) {
  if (f.startsWith("secrets/") || f === ".env") {
    console.error(`refusing to publish secret file: ${f}`);
    process.exit(1);
  }
}

async function gh(p, init = {}) {
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${p}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "sili-deploy",
      ...(init.headers || {}),
    },
  });
  return { status: res.status, body: await res.text() };
}

async function sha(p) {
  const r = await gh(`${p}?ref=${branch}`);
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error(`GET ${p} -> ${r.status}`);
  return JSON.parse(r.body).sha;
}

if (deleting) {
  for (const file of files) {
    const current = await sha(encodeURIComponent(file).replace(/%2F/g, "/"));
    if (!current) {
      console.log(`${file} -> already absent`);
      continue;
    }
    const r = await gh(encodeURIComponent(file).replace(/%2F/g, "/"), {
      method: "DELETE",
      body: JSON.stringify({ message: `Delete ${file}`, sha: current, branch }),
    });
    console.log(`${file} -> ${r.status} (deleted)`);
    if (r.status !== 200) {
      console.log(r.body.slice(0, 400));
      process.exit(1);
    }
  }
  process.exit(0);
}

for (const file of files) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) {
    console.error(`missing local file: ${file}`);
    process.exit(1);
  }
  const content = fs.readFileSync(full);
  const current = await sha(file);
  const r = await gh(file, {
    method: "PUT",
    body: JSON.stringify({
      message: `Update ${file}`,
      content: content.toString("base64"),
      sha: current || undefined,
      branch,
    }),
  });
  console.log(`${file} -> ${r.status} ${current ? "(updated)" : "(created)"}`);
  if (r.status !== 200 && r.status !== 201) {
    console.log(r.body.slice(0, 400));
    process.exit(1);
  }
}
