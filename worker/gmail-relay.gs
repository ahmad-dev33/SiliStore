/**
 * جسر بريد Gmail لمتجر Sili Store.
 * يرسل كل طلب إلى بريد المتجر من حسابك على Gmail. بلا حساب جديد وبلا مفتاح.
 *
 * الخطوات في script.google.com:
 * 1. مشروع جديد، ثم الصق هذا الملف كاملاً بدل المحتوى الموجود.
 * 2. غيّر SECRET إلى كلمة سر طويلة من عندك. وTO إن أردت بريداً آخر.
 * 3. Deploy ← New deployment ← Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. انسخ رابط الـ Web app، وأضف في آخره: ?secret=كلمة_السر
 * 5. ضع الرابط كسر في الخادم:
 *    cd worker && node node_modules/wrangler/bin/wrangler.js secret put MAIL_WEBHOOK_URL
 */

const TO = "ahmad.dana963@proton.me";
const SECRET = "غير-هذه-الكلمة-إلى-نص-طويل-وعشوائي";

function doPost(e) {
  try {
    if (!e || !e.parameter || e.parameter.secret !== SECRET) {
      return out({ ok: false, error: "bad secret" });
    }
    const body = JSON.parse(e.postData.contents);
    MailApp.sendEmail({
      to: TO,
      subject: body.subject || "طلب جديد",
      htmlBody: body.html || "",
    });
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function out(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
