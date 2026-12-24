// 驗證 Cloudflare Access JWT（RS256）。
// ACCESS_TEAM_DOMAIN 例：yourteam.cloudflareaccess.com；ACCESS_AUD 為 Access 應用程式的 Application Audience (AUD) Tag。
export type AccessEnv = { ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string };
export type AccessClaims = { sub: string; email: string; exp: number };

type Jwk = JsonWebKey & { kid?: string };
let cache: { at: number; team: string; keys: Jwk[] } | null = null;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function keys(team: string, force = false) {
  if (!force && cache && cache.team === team && Date.now() - cache.at < 10 * 60_000) return cache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("certs " + res.status);
  const data = (await res.json()) as { keys: Jwk[] };
  cache = { at: Date.now(), team, keys: data.keys || [] };
  return cache.keys;
}

export async function verifyAccessJwt(token: string, env: AccessEnv): Promise<AccessClaims | null> {
  const team = (env.ACCESS_TEAM_DOMAIN || "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const aud = (env.ACCESS_AUD || "").trim();
  if (!team || !aud) return null;
  try {
    const [h, p, s] = token.split(".");
    if (!h || !p || !s) return null;
    const header = json(h);
    if (header.alg !== "RS256") return null;
    let jwk = (await keys(team)).find((k) => k.kid === header.kid);
    if (!jwk) jwk = (await keys(team, true)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(h + "." + p));
    if (!ok) return null;
    const c = json(p);
    const now = Date.now() / 1000;
    const auds: string[] = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!auds.includes(aud)) return null;
    if (c.iss !== `https://${team}`) return null;
    if (typeof c.exp !== "number" || c.exp < now) return null;
    if (typeof c.nbf === "number" && c.nbf > now + 60) return null;
    if (typeof c.sub !== "string" || !c.sub || typeof c.email !== "string" || !c.email) return null;
    return { sub: c.sub, email: c.email, exp: c.exp };
  } catch {
    return null;
  }
}
