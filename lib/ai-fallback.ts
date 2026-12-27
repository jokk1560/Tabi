import { env } from 'cloudflare:workers'

export type ExtractedReceiptItem = {
  occurredAt: string
  merchant: string
  amount: number
  currency: 'JPY' | 'TWD'
  category: string
  entryType: 'expense' | 'suica_topup'
  paymentLabel: string
}

export type VisionExtractResult =
  | { ok: true; items: ExtractedReceiptItem[]; provider: 'gemini' | 'workers_ai'; model: string; isBackup: boolean }
  | { ok: false; error: string; status: number }

const GEMINI_PROMPT = `從這張信用卡消費明細或 Suica（西瓜卡）消費紀錄截圖中，逐筆擷取消費紀錄。
只回傳 JSON 陣列，每筆格式：
{"occurredAt":"YYYY-MM-DDTHH:mm","merchant":"店家或站名","amount":178,"currency":"JPY","category":"交通","entryType":"expense","paymentLabel":"Suica"}
規則：
1. 若是 Suica 儲值/加值（チャージ），entryType 設為 "suica_topup"，否則為 "expense"。
2. 金額必須是純數字；看不清或沒有消費紀錄請回傳空陣列 []，絕對不要捏造數字。
3. currency 僅限 "JPY" 或 "TWD"。`

const WORKERS_AI_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct'

async function logAiUsage(
  db: D1Database,
  seat: number,
  feature: string,
  provider: string,
  model: string,
  status: string,
  error?: string
) {
  try {
    await db
      .prepare('INSERT INTO ai_usage_log(id,seat,feature,provider,model,status,error,created_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), seat, feature, provider, model, status, error ? error.slice(0, 200) : null, new Date().toISOString())
      .run()
  } catch {
    // 記錄失敗不阻斷主流程
  }
}

function cleanExtractedItems(raw: unknown, defaultCurrency: 'JPY' | 'TWD'): ExtractedReceiptItem[] {
  if (!Array.isArray(raw)) return []
  const nowIso = new Date().toISOString().slice(0, 16)
  const out: ExtractedReceiptItem[] = []
  for (const r of raw.slice(0, 50)) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const amount = Number(o.amount)
    if (!Number.isFinite(amount) || amount <= 0) continue
    const currency = o.currency === 'TWD' || o.currency === 'JPY' ? o.currency : defaultCurrency
    const entryType = o.entryType === 'suica_topup' ? 'suica_topup' : 'expense'
    out.push({
      occurredAt: typeof o.occurredAt === 'string' && o.occurredAt ? o.occurredAt.slice(0, 24) : nowIso,
      merchant: typeof o.merchant === 'string' ? o.merchant.slice(0, 60) : '',
      amount,
      currency,
      category: typeof o.category === 'string' && o.category ? o.category.slice(0, 20) : entryType === 'suica_topup' ? '交通' : '其他',
      entryType,
      paymentLabel: typeof o.paymentLabel === 'string' ? o.paymentLabel.slice(0, 40) : '',
    })
  }
  return out
}

export async function extractReceiptWithFallback(opts: {
  db: D1Database
  seat: number
  mimeType: string
  base64: string
  bytes: Uint8Array
  defaultCurrency: 'JPY' | 'TWD'
  forceGeminiFail?: boolean
}): Promise<VisionExtractResult> {
  const key = (env as { GEMINI_API_KEY?: string }).GEMINI_API_KEY || process.env.GEMINI_API_KEY || ''
  let geminiErr = ''

  if (key && !opts.forceGeminiFail) {
    try {
      const resp = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ parts: [{ text: GEMINI_PROMPT }, { inline_data: { mime_type: opts.mimeType, data: opts.base64 } }] }],
            generationConfig: { response_mime_type: 'application/json', maxOutputTokens: 2048, temperature: 0 },
          }),
          signal: AbortSignal.timeout(15_000),
        }
      )
      if (resp.ok) {
        const data = (await resp.json()) as any
        const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text || '').join('') || ''
        const parsed = JSON.parse(text)
        const items = cleanExtractedItems(Array.isArray(parsed) ? parsed : parsed?.items, opts.defaultCurrency)
        await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'gemini', 'gemini-flash-latest', 'ok')
        return { ok: true, items, provider: 'gemini', model: 'gemini-flash-latest', isBackup: false }
      }
      geminiErr = `HTTP ${resp.status}`
      await resp.body?.cancel()
    } catch (e) {
      geminiErr = e instanceof Error ? e.message : 'Gemini 請求失敗'
    }
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'gemini', 'gemini-flash-latest', 'error', geminiErr)
  } else {
    geminiErr = opts.forceGeminiFail ? 'forced_fail_test' : 'missing_gemini_key'
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'gemini', 'gemini-flash-latest', 'skipped', geminiErr)
  }

  // 備援：Cloudflare Workers AI 免費額度（每日 10,000 Neurons）
  const ai = env.AI
  if (!ai) {
    return { ok: false, error: `Gemini 失敗（${geminiErr}），且未設定 Workers AI 備援。`, status: 503 }
  }

  try {
    const res = (await ai.run(WORKERS_AI_VISION_MODEL, {
      prompt: GEMINI_PROMPT,
      image: Array.from(opts.bytes),
      max_tokens: 1024,
    })) as { response?: string }
    const rawText = res?.response || ''
    const jsonMatch = rawText.match(/\[[\s\S]*\]/)
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : []
    const items = cleanExtractedItems(parsed, opts.defaultCurrency)
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'workers_ai', WORKERS_AI_VISION_MODEL, 'ok')
    return { ok: true, items, provider: 'workers_ai', model: WORKERS_AI_VISION_MODEL, isBackup: true }
  } catch (e) {
    const errMsg = e instanceof Error ? e.message : 'Workers AI 失敗'
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'workers_ai', WORKERS_AI_VISION_MODEL, 'error', errMsg)
    return { ok: false, error: `Gemini（${geminiErr}）與 Workers AI 備援皆失敗（${errMsg}），請手動輸入。`, status: 502 }
  }
}
