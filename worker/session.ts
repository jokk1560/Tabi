// 程式內 HMAC-SHA256 簽章 Session Cookie 與登入連結驗證（免 Cloudflare Access、免綁卡）。
export type SessionEnv = {
  TABI_SESSION_SECRET?: string;
  TABI_ROSTER_SHA256?: string;
  GEMINI_API_KEY?: string;
  SENTRY_DSN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  TABI_ORIGIN?: string;
  PHOTOS?: R2Bucket;
};

export type SessionClaims = { sub: string; email: string; exp: number };

const te = new TextEncoder();
const td = new TextDecoder();

function b64u(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64u(s: string): Uint8Array<ArrayBuffer> {
  const pad = "===".slice((s.length + 3) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", te.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", te.encode(input));
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("");
}

export async function onRoster(email: string, hashes = ""): Promise<boolean> {
  const invited = new Set(hashes.split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-f0-9]{64}$/.test(x)));
  if (!email || invited.size !== 3) return false;
  const hex = await sha256Hex(email.trim().toLowerCase());
  return invited.has(hex);
}

export async function signToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = b64u(te.encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, te.encode(body));
  return `${body}.${b64u(new Uint8Array(sig))}`;
}

export async function verifyToken<T extends Record<string, unknown>>(token: string, secret: string): Promise<T | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  try {
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify("HMAC", key, unb64u(sig), te.encode(body));
    if (!ok) return null;
    const data = JSON.parse(td.decode(unb64u(body))) as T;
    if (typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export async function createSessionToken(email: string, secret: string, ttlSeconds = 30 * 24 * 3600): Promise<string> {
  const norm = email.trim().toLowerCase();
  const sub = (await sha256Hex("tabi-seat:" + norm)).slice(0, 32);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return signToken({ sub, email: norm, exp }, secret);
}

export async function verifySessionToken(token: string, env: SessionEnv): Promise<SessionClaims | null> {
  const secret = (env.TABI_SESSION_SECRET || "").trim();
  if (!secret) return null;
  const data = await verifyToken<SessionClaims>(token, secret);
  if (!data || typeof data.sub !== "string" || !data.sub || typeof data.email !== "string" || !data.email) return null;
  if (!(await onRoster(data.email, env.TABI_ROSTER_SHA256))) return null;
  return data;
}
