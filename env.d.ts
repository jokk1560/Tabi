declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    PHOTOS?: R2Bucket;
    AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> };
    GEMINI_API_KEY?: string;
    TABI_ROSTER_SHA256?: string;
    TABI_SESSION_SECRET?: string;
    SENTRY_DSN?: string;
    RESEND_API_KEY?: string;
    RESEND_FROM?: string;
    TABI_ORIGIN?: string;
  }
}
