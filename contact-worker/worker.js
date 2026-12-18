// Contact form sender for cqarts.mymacguy.us.
// Checks the Cloudflare Turnstile token, validates the fields, then emails the
// message to TO_EMAIL (a secret) through Cloudflare Email Routing's send_email binding.
// The studio address is never in this code or on the page.
import { EmailMessage } from "cloudflare:email";

const REASONS = {
  general: "General inquiry",
  press: "Press",
  exhibitions: "Exhibitions or loans",
  teaching: "Teaching or talks",
  other: "Other",
};
const LIMITS = { name: 100, email: 200, message: 5000 };

function cors(origin, allowed) {
  return origin === allowed
    ? { "Access-Control-Allow-Origin": allowed, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}
function reply(status, body, headers) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}
const oneLine = (s) => String(s || "").replace(/[\r\n\t]+/g, " ").trim();
const b64 = (s) => { const bytes = new TextEncoder().encode(s); let bin = ""; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); };
const wrap76 = (s) => s.replace(/.{1,76}/g, (m) => m + "\r\n");

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGIN || "https://cqarts.mymacguy.us";
    const origin = request.headers.get("Origin") || "";
    const h = cors(origin, allowed);

    if (request.method === "OPTIONS") return new Response(null, { status: origin === allowed ? 204 : 403, headers: h });
    if (request.method !== "POST") return reply(405, { ok: false, error: "Method not allowed." }, h);
    if (origin !== allowed) return reply(403, { ok: false, error: "Not allowed." }, h);
    if (!env.TO_EMAIL || !env.TURNSTILE_SECRET || !env.FROM_EMAIL) return reply(503, { ok: false, error: "The contact form is not set up yet." }, h);

    let data;
    try {
      if (Number(request.headers.get("Content-Length") || 0) > 20000) throw new Error("too big");
      data = await request.json();
    } catch { return reply(400, { ok: false, error: "Please check the form and try again." }, h); }

    // Honeypot: real visitors never fill this hidden field.
    if (data.website) return reply(200, { ok: true }, h);

    const name = oneLine(data.name);
    const email = oneLine(data.email);
    const reason = String(data.reason || "");
    const message = String(data.message || "").replace(/\r\n?/g, "\n").trim();
    const token = String(data.token || "");

    if (!name || name.length > LIMITS.name) return reply(400, { ok: false, error: "Please enter your name (100 characters at most)." }, h);
    if (email.length > LIMITS.email || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(email)) return reply(400, { ok: false, error: "Please enter a valid email address." }, h);
    if (!REASONS[reason]) return reply(400, { ok: false, error: "Please choose a reason." }, h);
    if (message.length < 10 || message.length > LIMITS.message) return reply(400, { ok: false, error: "Please write a message of 10 to 5,000 characters." }, h);
    if (!token || token.length > 2048) return reply(400, { ok: false, error: "Please complete the human check." }, h);

    // Human check: verify the Turnstile token with Cloudflare.
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET);
    form.append("response", token);
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) form.append("remoteip", ip);
    let verdict;
    try {
      const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
      verdict = await r.json();
    } catch { return reply(502, { ok: false, error: "The human check could not be verified. Please try again." }, h); }
    if (!verdict.success || (verdict.hostname && "https://" + verdict.hostname !== allowed)) {
      return reply(400, { ok: false, error: "The human check failed. Please try again." }, h);
    }

    const subject = `[cqarts] ${REASONS[reason]}: ${name}`;
    const body = [
      `Name: ${name}`,
      `Email: ${email}`,
      `Reason: ${REASONS[reason]}`,
      "",
      message,
      "",
      "--",
      "Sent from the contact form on cqarts.mymacguy.us",
    ].join("\n");
    const raw = [
      `From: "cqarts contact form" <${env.FROM_EMAIL}>`,
      `To: <${env.TO_EMAIL}>`,
      `Reply-To: <${email}>`,
      `Subject: =?UTF-8?B?${b64(subject)}?=`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@${env.FROM_EMAIL.split("@")[1]}>`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="utf-8"',
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(b64(body)),
    ].join("\r\n");

    try {
      await env.CONTACT_EMAIL.send(new EmailMessage(env.FROM_EMAIL, env.TO_EMAIL, raw));
    } catch (e) {
      console.error("send failed", e && e.message);
      return reply(502, { ok: false, error: "Your message could not be sent just now. Please try again later." }, h);
    }
    return reply(200, { ok: true }, h);
  },
};
