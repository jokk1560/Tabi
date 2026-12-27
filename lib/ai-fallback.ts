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
只回傳單行精簡 JSON 陣列（勿縮排、勿換行），每筆格式：
{"occurredAt":"YYYY-MM-DDTHH:mm","merchant":"店家或站名","amount":178,"currency":"JPY","category":"交通","entryType":"expense","paymentLabel":"Suica"}
規則：
1. 若是 Suica 儲值/加值（チャージ），entryType 設為 "suica_topup"，否則為 "expense"。
2. 金額必須是純數字；看不清或沒有消費紀錄請回傳空陣列 []，絕對不要捏造數字。
3. currency 僅限 "JPY" 或 "TWD"。`

// 依品質與 Neurons 成本排序：Gemma 4（約 48.5 Neurons/張、支援座標且免 agree）優先，Qwen 3.8 與 Mistral 3.1 次之。
export const WORKERS_AI_VISION_MODELS = [
  { id: '@cf/google/gemma-4-26b-a4b-it', disableThinking: true },
  { id: '@cf/qwen/qwen3.8-27b', disableThinking: true },
  { id: '@cf/mistralai/mistral-small-3.1-24b-instruct', disableThinking: false },
] as const

export function extractAiMessageText(res: unknown): string {
  if (!res || typeof res !== 'object') return ''
  const r = res as { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> }
  if (typeof r.response === 'string') return r.response
  if (r.response && typeof r.response === 'object') return JSON.stringify(r.response)
  const content = r.choices?.[0]?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content.map((p: any) => (typeof p === 'string' ? p : p?.text || '')).join('')
  }
  return ''
}

function recoverTruncatedArrayObjects(raw: string): unknown[] {
  const start = raw.indexOf('[')
  if (start === -1) return []
  const out: unknown[] = []
  let depth = 0
  let inStr = false
  let esc = false
  let objStart = -1
  for (let i = start + 1; i < raw.length; i++) {
    const ch = raw[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') {
      inStr = true
      continue
    }
    if (ch === '{') {
      if (depth === 0) objStart = i
      depth++
    } else if (ch === '}' && depth > 0) {
      depth--
      if (depth === 0 && objStart !== -1) {
        try {
          out.push(JSON.parse(raw.slice(objStart, i + 1)))
        } catch {
          // 忽略片段損毀的項目
        }
        objStart = -1
      }
    }
  }
  return out
}

export function parseJsonArrayItems(raw: unknown): { parsed: boolean; items: unknown[] } {
  if (Array.isArray(raw)) return { parsed: true, items: raw }
  if (raw && typeof raw === 'object' && Array.isArray((raw as any).items)) {
    return { parsed: true, items: (raw as any).items }
  }
  if (typeof raw !== 'string') return { parsed: false, items: [] }

  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  if (!cleaned) return { parsed: false, items: [] }

  try {
    const obj = JSON.parse(cleaned)
    if (Array.isArray(obj)) return { parsed: true, items: obj }
    if (obj && typeof obj === 'object' && Array.isArray((obj as any).items)) {
      return { parsed: true, items: (obj as any).items }
    }
  } catch {
    const bracketMatch = cleaned.match(/\[[\s\S]*\]/)
    if (bracketMatch) {
      try {
        const arr = JSON.parse(bracketMatch[0])
        if (Array.isArray(arr)) return { parsed: true, items: arr }
      } catch {
        // 往下嘗試逐筆回復未截斷的 JSON 物件
      }
    }
  }

  const recovered = recoverTruncatedArrayObjects(cleaned)
  if (recovered.length) return { parsed: true, items: recovered }
  return { parsed: false, items: [] }
}

export async function runWorkersAiVisionJson(opts: {
  mimeType: string
  base64: string
  prompt: string
  maxTokens?: number
  allowEmpty?: boolean
}): Promise<{ items: unknown[]; model: string }> {
  const ai = (env as { AI?: { run: (m: string, i: Record<string, unknown>) => Promise<unknown> } }).AI
  if (!ai) throw new Error('Workers AI binding not configured')

  const errors: string[] = []
  const dataUri = `data:${opts.mimeType};base64,${opts.base64}`

  for (const m of WORKERS_AI_VISION_MODELS) {
    try {
      const payload: Record<string, unknown> = {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: opts.prompt },
              { type: 'image_url', image_url: { url: dataUri } },
            ],
          },
        ],
        max_tokens: opts.maxTokens ?? 4096,
        temperature: 0,
      }
      if (m.disableThinking) {
        payload.chat_template_kwargs = { enable_thinking: false }
      }
      const res = await ai.run(m.id, payload)
      const text = extractAiMessageText(res)
      const { parsed, items } = parseJsonArrayItems(text)
      if (parsed && (opts.allowEmpty || items.length > 0)) {
        return { items, model: m.id }
      }
      errors.push(`${m.id}: ${parsed ? 'empty' : 'unparseable'}`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      errors.push(`${m.id}: ${msg}`)
    }
  }

  throw new Error(errors.join('; '))
}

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
        const { items: rawItems } = parseJsonArrayItems(text)
        const items = cleanExtractedItems(rawItems, opts.defaultCurrency)
        await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'gemini', 'gemini-flash-latest', 'ok')
        return { ok: true, items, provider: 'gemini', model: 'gemini-flash-latest', isBackup: false }
      }
      const errJson = (await resp.json().catch(() => null)) as { error?: { message?: string; status?: string } } | null
      const errDetail = [errJson?.error?.status, errJson?.error?.message].filter(Boolean).join(': ')
      geminiErr = errDetail ? `${resp.status}: ${errDetail}` : `HTTP ${resp.status}`
    } catch (e) {
      geminiErr = e instanceof Error ? e.message : 'Gemini 請求失敗'
    }
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'gemini', 'gemini-flash-latest', 'error', geminiErr)
  } else {
    geminiErr = opts.forceGeminiFail ? 'forced_fail_test' : 'missing_gemini_key'
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'gemini', 'gemini-flash-latest', 'skipped', geminiErr)
  }

  if (!env.AI) {
    return { ok: false, error: `Gemini 失敗（${geminiErr}），且未設定 Workers AI 備援。`, status: 503 }
  }

  try {
    const aiRes = await runWorkersAiVisionJson({
      mimeType: opts.mimeType,
      base64: opts.base64,
      prompt: GEMINI_PROMPT,
      maxTokens: 2048,
      allowEmpty: true,
    })
    const items = cleanExtractedItems(aiRes.items, opts.defaultCurrency)
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'workers_ai', aiRes.model, 'ok')
    return { ok: true, items, provider: 'workers_ai', model: aiRes.model, isBackup: true }
  } catch (e) {
    const errMsg = e instanceof Error ? e.message : 'Workers AI 失敗'
    await logAiUsage(opts.db, opts.seat, 'receipt_extract', 'workers_ai', WORKERS_AI_VISION_MODELS[0].id, 'error', errMsg)
    return { ok: false, error: `Gemini（${geminiErr}）與 Workers AI 備援皆失敗（${errMsg}），請手動輸入。`, status: 502 }
  }
}
