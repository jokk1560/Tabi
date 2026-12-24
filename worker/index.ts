import app from "vinext/server/fetch-handler";
import { verifyAccessJwt, type AccessEnv } from "./access";

// Cloudflare 部署入口：
// 1. 一律刪除外部送來的 oai-authenticated-user-* 標頭，防止偽造身分。
// 2. 只有通過 Cloudflare Access（Email 驗證碼）簽發、且驗章成功的 JWT 才會轉成身分標頭交給 App。
// 3. Access 只保護 /login；其他路徑（含 ?share= 公開唯讀連結）匿名可看。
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

function sessionCookie(value: string, maxAge: number) {
  return `${SESSION}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}`;
}

export default {
  async fetch(req: Request, env: AccessEnv, ctx: unknown) {
    const url = new URL(req.url);
    const headers = new Headers(req.headers);
    for (const name of [...headers.keys()]) {
      if (name.toLowerCase().startsWith(IDENTITY_PREFIX)) headers.delete(name);
    }

    // 登出：清掉本站 session，再交給 Access 登出。
    if (url.pathname === "/logout") {
      return new Response(null, {
        status: 302,
        headers: { Location: "/cdn-cgi/access/logout", "Set-Cookie": sessionCookie("", 0), "Cache-Control": "no-store" },
      });
    }

    const fromAccess = req.headers.get("cf-access-jwt-assertion") || "";
    const token = fromAccess || readCookie(req, SESSION);
    const claims = token ? await verifyAccessJwt(token, env) : null;

    // /login 由 Cloudflare Access 保護；通過後把 JWT 存成本站 cookie，回首頁。
    if (url.pathname === "/login") {
      if (!claims) {
        return new Response("登入尚未完成：Cloudflare Access 未設定或驗證失敗。", {
          status: 401,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
      return new Response(null, {
        status: 302,
        headers: { Location: "/", "Set-Cookie": sessionCookie(token, claims.exp - Date.now() / 1000), "Cache-Control": "no-store" },
      });
    }

    // 公開唯讀連結一律以匿名身分處理，避免登入者在分享模式下帶入身分。
    const isShare = url.searchParams.has("share");
    if (claims && !isShare) {
      headers.set(IDENTITY_PREFIX + "id", claims.sub);
      headers.set(IDENTITY_PREFIX + "email", claims.email);
    }

    const res = await (app as unknown as Handler).fetch(new Request(req, { headers }), env, ctx);
    // cookie 過期或無效時順手清除。
    if (!claims && readCookie(req, SESSION)) {
      const out = new Response(res.body, res);
      out.headers.append("Set-Cookie", sessionCookie("", 0));
      return out;
    }
    return res;
  },
};
