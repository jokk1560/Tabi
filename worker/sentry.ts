// 輕量級 Sentry Envelope 回報模組（Worker 端使用，無外部套件依賴、不硬編碼 DSN）。
export type ParsedSentryDsn = {
  dsn: string;
  endpoint: string;
  publicKey: string;
};

export function parseSentryDsn(raw?: string): ParsedSentryDsn | null {
  const dsn = (raw || "").trim();
  if (!dsn) return null;
  try {
    const url = new URL(dsn);
    const publicKey = url.username;
    const projectId = url.pathname.replace(/^\/+/, "").split("/")[0];
    if (!publicKey || !projectId || !url.host) return null;
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return {
      dsn,
      endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
      publicKey,
    };
  } catch {
    return null;
  }
}

export function sanitizeRequestUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

function randomEventId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function parseStackFrames(stack?: string) {
  if (!stack) return [];
  const lines = stack.split("\n").slice(1, 20);
  const frames: Array<{ filename: string; function: string; lineno?: number; colno?: number }> = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const match =
      /^at\s+(?:(.+?)\s+\()?(.*?):(\d+):(\d+)\)?$/.exec(line) ||
      /^at\s+(?:(.+?)\s+\()?(.*?)\)?$/.exec(line);
    if (!match) continue;
    frames.push({
      function: (match[1] || "<anonymous>").slice(0, 120),
      filename: (match[2] || "worker").slice(0, 200),
      ...(match[3] ? { lineno: Number(match[3]) } : {}),
      ...(match[4] ? { colno: Number(match[4]) } : {}),
    });
  }
  return frames.reverse();
}

export type SentryReportInput = {
  dsn?: string;
  release?: string;
  req: Request;
  err?: unknown;
  status: number;
  detail?: string;
};

export async function reportSentryError(
  input: SentryReportInput,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  const parsed = parseSentryDsn(input.dsn);
  if (!parsed) return false;

  try {
    const eventId = randomEventId();
    const cleanUrl = sanitizeRequestUrl(input.req.url);
    const pathname = cleanUrl ? new URL(cleanUrl).pathname : "/";
    const errObj = input.err instanceof Error ? input.err : null;
    const type = errObj?.name || `HTTP${input.status}`;
    const message = (
      errObj?.message ||
      (input.err !== undefined ? String(input.err) : input.detail || `HTTP ${input.status} response`)
    )
      .replace(/([?&](?:token|code|key|secret|password)=)[^&\s"']+/gi, "$1[redacted]")
      .replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [redacted]")
      .slice(0, 1000);
    const frames = parseStackFrames(errObj?.stack);

    const envelopeHeader = JSON.stringify({
      event_id: eventId,
      sent_at: new Date().toISOString(),
      dsn: parsed.dsn,
    });
    const itemHeader = JSON.stringify({
      type: "event",
      content_type: "application/json",
    });
    const payload = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "javascript",
      level: "error",
      environment: "cloudflare-worker",
      ...(input.release ? { release: `tabi@${input.release}` } : {}),
      server_name: "tabi-worker",
      transaction: `${input.req.method} ${pathname}`,
      request: {
        method: input.req.method,
        url: cleanUrl || pathname,
      },
      exception: {
        values: [
          {
            type,
            value: message,
            ...(frames.length ? { stacktrace: { frames } } : {}),
          },
        ],
      },
      tags: {
        runtime: "cloudflare-workers",
        http_status: String(input.status),
      },
    });

    const res = await fetchImpl(parsed.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=tabi-worker/1.0`,
      },
      body: `${envelopeHeader}\n${itemHeader}\n${payload}\n`,
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
