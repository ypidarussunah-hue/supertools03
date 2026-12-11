declare const Netlify: { env: { get(name: string): string | undefined } };

const encoder = new TextEncoder();
const COOKIE_NAME = "st03_access";
const SESSION_SECONDS = 12 * 60 * 60;

type Role = "p3h" | "admin";

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
function safeEqual(a: string, b: string): boolean {
  const aa = encoder.encode(a), bb = encoder.encode(b);
  let diff = aa.length ^ bb.length;
  for (let i = 0; i < Math.max(aa.length, bb.length); i++) diff |= (aa[i] || 0) ^ (bb[i] || 0);
  return diff === 0;
}
async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function makeToken(secret: string, role: Role): Promise<string> {
  const payload = base64Url(encoder.encode(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
    role,
  })));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload)));
  return `${payload}.${base64Url(signature)}`;
}
async function tokenRole(token: string | undefined, secret: string): Promise<Role | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await signingKey(secret), fromBase64Url(parts[1]), encoder.encode(parts[0]));
    if (!ok) return null;
    const raw = new TextDecoder().decode(fromBase64Url(parts[0]));
    // Token lama (sebelum mode Admin) berisi angka expiry saja -> peran P3H.
    if (/^\d+$/.test(raw)) return Number(raw) > Math.floor(Date.now() / 1000) ? "p3h" : null;
    const data = JSON.parse(raw);
    if (!Number.isFinite(data.exp) || data.exp <= Math.floor(Date.now() / 1000)) return null;
    return data.role === "admin" ? "admin" : "p3h";
  } catch { return null; }
}
function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i >= 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
}
function headers(extra: HeadersInit = {}): Headers {
  const h = new Headers(extra);
  h.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "no-referrer");
  return h;
}
function json(body: unknown, status = 200, extra: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: headers({ "Content-Type": "application/json; charset=utf-8", ...extra }) });
}
function sessionCookie(token: string): string {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}
function loginPage(message = "Masukkan kata sandi untuk melanjutkan.", status = 401): Response {
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akses Workspace | LP3H Darussunah</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:linear-gradient(145deg,#071a31,#12345b);font:15px/1.5 system-ui,Arial,sans-serif;color:#13243a}.card{width:min(100%,410px);background:#fff;border-radius:20px;padding:30px;box-shadow:0 24px 70px #0005}.brand{font-weight:800;color:#0b1f3a;margin-bottom:22px}.eyebrow{color:#98751f;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}h1{margin:5px 0 8px;color:#0b1f3a;font-size:25px}.desc{color:#64748b;font-size:13px;margin:0 0 20px}.msg{padding:10px 12px;border-radius:9px;background:#f1f5f9;color:#475569;font-size:12px;margin:0 0 15px}label{display:block;font-size:12px;font-weight:700;margin:0 0 7px}input{width:100%;padding:12px 13px;border:1px solid #cbd5e1;border-radius:10px;font:inherit}button{width:100%;border:0;border-radius:10px;padding:12px;margin-top:13px;background:#d4af37;color:#101f32;font-weight:800;font-size:14px;cursor:pointer}.foot{margin-top:20px;text-align:center;color:#94a3b8;font-size:11px}</style></head><body><main class="card"><div class="brand">LP3H DARUSSUNAH · Workspace Internal P3H</div><div class="eyebrow">Akses terbatas</div><h1>Selamat datang</h1><p class="desc">Masukkan kata sandi untuk membuka Workspace.</p><p class="msg">${message}</p><form method="post" action="/__auth/login"><label for="password">Kata sandi akses</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus><button type="submit">Masuk ke Workspace</button></form><div class="foot">Akses internal · LP3H Darussunah</div></main></body></html>`;
  return new Response(html, { status, headers: headers({ "Content-Type": "text/html; charset=utf-8" }) });
}

// Proxy ke Google Apps Script: URL + token hanya ada di server.
// P3H yang sudah login boleh sinkron/usul; token tidak pernah dikirim ke browser.
async function gasProxy(request: Request): Promise<Response> {
  const gasUrl = Netlify.env.get("GAS_WEB_APP_URL");
  const gasSecret = Netlify.env.get("GAS_SHARED_SECRET");
  if (!gasUrl || !gasSecret) {
    return json({ status: "error", message: "Server belum dikonfigurasi Admin (GAS_WEB_APP_URL / GAS_SHARED_SECRET)." }, 503);
  }
  try {
    if (request.method === "GET") {
      const target = new URL(gasUrl);
      target.searchParams.set("token", gasSecret);
      const upstream = await fetch(target.toString(), { cache: "no-store" });
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: headers({ "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8" }),
      });
    }
    if (request.method === "POST") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return json({ status: "error", message: "Body tidak valid." }, 400);
      const upstream = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, token: gasSecret }),
      });
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: headers({ "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8" }),
      });
    }
    return json({ status: "error", message: "Metode tidak didukung." }, 405);
  } catch {
    return json({ status: "error", message: "Gagal menghubungi server Google Sheets." }, 502);
  }
}

export default async (request: Request): Promise<Response | undefined> => {
  const url = new URL(request.url);
  const password = Netlify.env.get("P3H_PASSCODE");
  const adminPassword = Netlify.env.get("P3H_ADMIN_PASSCODE");
  const secret = Netlify.env.get("P3H_COOKIE_SECRET");

  if (!password || !secret || secret.length < 32) {
    return new Response("Konfigurasi gate belum lengkap: set P3H_PASSCODE dan P3H_COOKIE_SECRET di Netlify Environment variables (scope Edge Functions), lalu deploy ulang.", { status: 503, headers: headers({ "Content-Type": "text/plain; charset=utf-8" }) });
  }
  if (url.pathname === "/__auth/logout") {
    return new Response(null, { status: 303, headers: headers({ Location: "/", "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` }) });
  }
  if (url.pathname === "/__auth/login" && request.method === "POST") {
    let submitted = "";
    try { const form = await request.formData(); submitted = String(form.get("password") || ""); }
    catch { return loginPage("Permintaan login tidak valid.", 400); }
    // Kata sandi Admin langsung masuk sebagai Admin; kata sandi P3H sebagai P3H.
    const role: Role | null = adminPassword && safeEqual(submitted, adminPassword) ? "admin"
      : safeEqual(submitted, password) ? "p3h" : null;
    if (!role) return loginPage("Kata sandi tidak cocok. Silakan coba lagi.", 401);
    const token = await makeToken(secret, role);
    return new Response(null, { status: 303, headers: headers({ Location: "/", "Set-Cookie": sessionCookie(token) }) });
  }

  const role = await tokenRole(readCookie(request, COOKIE_NAME), secret);
  if (!role) {
    if (url.pathname.startsWith("/__auth/") || url.pathname.startsWith("/__api/")) {
      return json({ status: "error", message: "Belum login." }, 401);
    }
    return loginPage();
  }

  if (url.pathname === "/__auth/me") return json({ role });
  if (url.pathname === "/__auth/admin" && request.method === "POST") {
    if (!adminPassword) return json({ status: "error", message: "P3H_ADMIN_PASSCODE belum diatur Admin di Netlify." }, 503);
    const body = await request.json().catch(() => null);
    const submitted = String(body?.password || "");
    if (!safeEqual(submitted, adminPassword)) return json({ status: "error", message: "Kata sandi Admin tidak cocok." }, 401);
    const token = await makeToken(secret, "admin");
    return json({ role: "admin" }, 200, { "Set-Cookie": sessionCookie(token) });
  }
  if (url.pathname === "/__auth/admin-logout" && request.method === "POST") {
    const token = await makeToken(secret, "p3h");
    return json({ role: "p3h" }, 200, { "Set-Cookie": sessionCookie(token) });
  }
  if (url.pathname === "/__api/gas") return gasProxy(request);

  return undefined;
};
