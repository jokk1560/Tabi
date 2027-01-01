import app from "vinext/server/fetch-handler";
import { version as APP_VERSION } from "../package.json";
import { reportSentryError } from "./sentry";
import { createSessionToken, onRoster, verifySessionToken, verifyToken, type SessionEnv } from "./session";

// Cloudflare 部署入口（免 Cloudflare Access、免綁卡）：
// 1. 一律刪除外部送來的 oai-authenticated-user-* 標頭，防止偽造身分。
// 2. 透過程式內簽章 Cookie（tabi_session）驗證旅伴身分，僅白名單（TABI_ROSTER_SHA256）可登入。
// 3. 公開唯讀連結（?share=）維持匿名、隱藏金額；未登入的寫入請求一律擋下。
const SESSION = "tabi_session";
const IDENTITY_PREFIX = "oai-authenticated-user-";

type Handler = { fetch(req: Request, env: unknown, ctx: unknown): Promise<Response> | Response };

function readCookie(req: Request, name: string) {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

function sessionCookie(value: string, maxAge: number, secure: boolean) {
  const sec = secure ? "; Secure" : "";
  return `${SESSION}=${value}; Path=/; HttpOnly${sec}; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}`;
}

function loginPage(message = "") {
  const err = message ? `<p class="err">${message}</p>` : "";
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>旅伴登入 · Tabi</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#f6f5f2;color:#1f2328;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{background:#fff;border:1px solid #e5e2dc;border-radius:14px;padding:24px;max-width:380px;width:100%;box-shadow:0 6px 24px rgba(0,0,0,.06)}h1{font-size:1.25rem;margin:0 0 8px}p{font-size:.92rem;color:#57606a;line-height:1.5;margin:0 0 16px}.err{color:#cf222e;background:#ffebe9;padding:8px 12px;border-radius:8px;font-size:.88rem}label{display:block;font-size:.85rem;font-weight:600;margin-bottom:6px}input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d0d7de;border-radius:8px;font-size:1rem;margin-bottom:12px}button{width:100%;padding:10px 14px;border:0;border-radius:8px;background:#1f2328;color:#fff;font-size:.95rem;font-weight:600;cursor:pointer}a{display:block;text-align:center;margin-top:12px;font-size:.85rem;color:#57606a;text-decoration:none}</style></head><body><main><h1>旅伴手帳登入</h1><p>輸入核准的旅伴 Email 即可登入。</p>${err}<form method="post" action="/login"><label for="email">旅伴 Email</label><input id="email" name="email" type="email" required placeholder="name@example.com"><button type="submit">登入</button></form><a href="/">返回首頁</a></main></body></html>`;
}

function scheduleSentry(ctx: unknown, task: Promise<boolean>) {
  const waitUntil = (ctx as { waitUntil?: (p: Promise<unknown>) => void } | null)?.waitUntil;
  if (typeof waitUntil === "function") {
    waitUntil.call(ctx, task);
  }
}

export default {
  async fetch(req: Request, env: SessionEnv, ctx: unknown) {
    const url = new URL(req.url);
    const secure = url.protocol === "https:";
    const headers = new Headers(req.headers);
    for (const name of [...headers.keys()]) {
      if (name.toLowerCase().startsWith(IDENTITY_PREFIX)) headers.delete(name);
    }

    // 登出：清除本站 session cookie。
    if (url.pathname === "/logout") {
      return new Response(null, {
        status: 302,
        headers: { Location: "/", "Set-Cookie": sessionCookie("", 0, secure), "Cache-Control": "no-store" },
      });
    }

    // 登入：支援 GET /login?token=...（認領連結）或 POST /login（Email + 認領碼）。
    if (url.pathname === "/login") {
      const secret = (env.TABI_SESSION_SECRET || "").trim();
      if (!secret) {
        return new Response("系統尚未設定 TABI_SESSION_SECRET。", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
      let tokenParam = url.searchParams.get("token")?.trim() || "";
      let formEmail = "";
      if (req.method === "POST") {
        const form = await req.formData().catch(() => null);
        formEmail = String(form?.get("email") || "").trim().toLowerCase();
        tokenParam = String(form?.get("code") || "").trim();
      }
      if (req.method === "GET" && !tokenParam) {
        return new Response(loginPage(), { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
      }
      // 使用者指示：輸入核准（白名單）信箱即可登入；舊認領連結仍相容。
      let email = formEmail;
      if (tokenParam) {
        const invite = await verifyToken<{ email?: string; exp: number }>(tokenParam, secret);
        email = (invite?.email || "").trim().toLowerCase();
        if (!invite || (formEmail && formEmail !== email)) email = "";
      }
      if (!email || !(await onRoster(email, env.TABI_ROSTER_SHA256))) {
        return new Response(loginPage("此 Email 不在核准旅伴名單內，請確認輸入的是核准信箱。"), {
          status: 401,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
      const session = await createSessionToken(email, secret);
      return new Response(null, {
        status: 302,
        headers: { Location: "/", "Set-Cookie": sessionCookie(session, 30 * 24 * 3600, secure), "Cache-Control": "no-store" },
      });
    }

    const rawCookie = readCookie(req, SESSION);
    const claims = rawCookie ? await verifySessionToken(rawCookie, env) : null;

    // 公開唯讀連結一律以匿名身分處理，避免登入者在分享模式下帶入身分。
    const isShare = url.searchParams.has("share");
    if (claims && !isShare) {
      headers.set(IDENTITY_PREFIX + "id", claims.sub);
      headers.set(IDENTITY_PREFIX + "email", claims.email);
    }

    try {
      const res = await (app as unknown as Handler).fetch(new Request(req, { headers }), env, ctx);
      if (res.status >= 500 && env.SENTRY_DSN) {
        const cloned = res.clone();
        scheduleSentry(
          ctx,
          cloned
            .text()
            .catch(() => "")
            .then((body) =>
              reportSentryError({
                dsn: env.SENTRY_DSN,
                release: APP_VERSION,
                req,
                status: res.status,
                detail: body ? body.slice(0, 400) : `HTTP ${res.status}`,
              })
            )
        );
      }
      if (!claims && rawCookie) {
        const out = new Response(res.body, res);
        out.headers.append("Set-Cookie", sessionCookie("", 0, secure));
        return out;
      }
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[worker] unhandled fetch error:", url.pathname, err);
      scheduleSentry(
        ctx,
        reportSentryError({
          dsn: env.SENTRY_DSN,
          release: APP_VERSION,
          req,
          err,
          status: 500,
        })
      );
      if (url.pathname.startsWith("/api/")) {
        return Response.json(
          { error: "伺服器發生未預期錯誤：" + msg },
          { status: 500, headers: { "Cache-Control": "private, no-store" } }
        );
      }
      return new Response("Internal Server Error", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  },
};
