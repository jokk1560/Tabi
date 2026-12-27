export type LedgerSource =
  | 'manual'
  | 'wallet_tap'
  | 'bank_notification'
  | 'voice'
  | 'screenshot'
  | 'csv'
  | 'paste'

export type ParsedExpense = {
  amount: number
  currency: 'JPY' | 'TWD'
  merchant: string
  category: string
  paymentLabel: string
  occurredAt: string
  entryType: 'expense' | 'suica_topup'
}

export function sanitizePaymentLabel(raw: string): string {
  const s = (raw || '').trim()
  if (!s) return ''
  // 遮罩超過 4 碼的連續數字，避免誤存完整卡號
  return s.replace(/\d{5,}/g, (m) => `••••${m.slice(-4)}`).slice(0, 40)
}

export function guessCategory(text: string): string {
  const t = text.toLowerCase()
  if (/suica|pasmo|jr|地鐵|metro|車資|電車|巴士|計程車|taxi|新幹線/.test(t)) return '交通'
  if (/拉麵|燒肉|壽司|咖啡|starbucks|7-11|seven|lawson|familymart|全家|超商|餐|食|飲/.test(t)) return '餐飲'
  if (/飯店|hotel|住宿|民宿|東橫/.test(t)) return '住宿'
  if (/藥妝|唐吉|uniqlo|bic|百貨|購物|伴手禮|紀念/.test(t)) return '購物'
  if (/門票|神社|寺|博物館|樂園|展望台/.test(t)) return '門票'
  return '其他'
}

const CN_DIGITS: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 兩: 2, 貳: 2, 三: 3, 參: 3,
  四: 4, 肆: 4, 五: 5, 伍: 5, 六: 6, 陸: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9,
}
const CN_SMALL_UNITS: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 }
const CN_BIG_UNITS: Record<string, number> = { 萬: 10000, 億: 100000000 }

/** 將中文數字（含「一千二」「八十五」「一百零五」等口語寫法）轉成數值 */
export function parseChineseNumber(raw: string): number | null {
  const s = (raw || '').trim()
  if (!s) return null
  const [intPart, decPart] = s.split('點')
  if (s.includes('點') && (!intPart || !decPart || s.split('點').length > 2)) return null

  let total = 0
  let section = 0
  let currentDigit: number | null = null
  let lastUnit = 0
  let hadZero = false

  for (let i = 0; i < intPart.length; i++) {
    const ch = intPart[i]
    if (ch in CN_DIGITS) {
      const d = CN_DIGITS[ch]
      if (d === 0) {
        hadZero = true
        currentDigit = null
      } else {
        currentDigit = d
      }
      continue
    }
    if (ch in CN_SMALL_UNITS) {
      const u = CN_SMALL_UNITS[ch]
      const factor = currentDigit ?? (u === 10 ? 1 : 0)
      if (factor === 0) return null
      section += factor * u
      currentDigit = null
      lastUnit = u
      hadZero = false
      continue
    }
    if (ch in CN_BIG_UNITS) {
      const u = CN_BIG_UNITS[ch]
      if (currentDigit !== null) {
        section += currentDigit
        currentDigit = null
      }
      if (section === 0) return null
      total += section * u
      section = 0
      lastUnit = u
      hadZero = false
      continue
    }
    return null
  }

  if (currentDigit !== null) {
    // 口語省略尾數單位：如「一千二」= 1200、「一百五」= 150、「一萬二」= 12000
    if (!hadZero && lastUnit >= 100) {
      section += currentDigit * (lastUnit / 10)
    } else {
      section += currentDigit
    }
  }

  let value = total + section
  if (decPart) {
    let decStr = ''
    for (const ch of decPart) {
      if (!(ch in CN_DIGITS)) return null
      decStr += String(CN_DIGITS[ch])
    }
    value += Number(`0.${decStr}`)
  }

  return Number.isFinite(value) && value > 0 ? value : null
}

export function parseExpenseText(
  rawText: string,
  defaultCurrency: 'JPY' | 'TWD',
  nowIso = new Date().toISOString(),
  options?: { allowBareTrailingAmount?: boolean }
): ParsedExpense | null {
  const text = (rawText || '').trim()
  if (!text) return null

  let currency: 'JPY' | 'TWD' = defaultCurrency
  if (/(?:JPY|JP[¥￥]|[¥￥]|日圓|日幣|円)/i.test(text)) currency = 'JPY'
  else if (/(?:TWD|NT\$|NTD|台幣|新台幣)/i.test(text)) currency = 'TWD'

  // 擷取金額（支援阿拉伯數字、千分位、$ / NT$ / ¥ 前綴、中文數字與口語省略寫法）
  let matchedRaw = ''
  let amount = 0

  const arabicMatch =
    text.match(/(?:NT\$|NTD|TWD|JPY|JP[¥￥]|[¥￥$＄])\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)/i) ||
    text.match(/([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s*(?:円|日圓|日幣|台幣|新台幣|元|塊錢|塊|TWD|JPY|NTD|[$＄])/i) ||
    text.match(/消費(?:金額)?[:：\s]*([0-9,]+(?:\.[0-9]+)?)/)

  if (arabicMatch) {
    matchedRaw = arabicMatch[0]
    amount = Number(arabicMatch[1].replace(/,/g, ''))
  } else {
    const cnWithUnit = text.match(
      /([零〇一二兩三四五六七八九十百千萬億壹貳參肆伍陸柒捌玖拾佰仟點]+)\s*(?:円|日圓|日幣|台幣|新台幣|元|塊錢|塊)/
    )
    if (cnWithUnit) {
      const parsedCn = parseChineseNumber(cnWithUnit[1])
      if (parsedCn && parsedCn > 0) {
        matchedRaw = cnWithUnit[0]
        amount = parsedCn
      }
    } else if (options?.allowBareTrailingAmount) {
      const cnTrailing = text.match(/([零〇一二兩三四五六七八九十百千萬億壹貳參肆伍陸柒捌玖拾佰仟點]*[十百千萬拾佰仟][零〇一二兩三四五六七八九十百千萬億壹貳參肆伍陸柒捌玖拾佰仟點]*)\s*$/)
      const numTrailing = text.match(/(?:^|\s)([0-9]+(?:\.[0-9]+)?)\s*$/)
      if (cnTrailing) {
        const parsedCn = parseChineseNumber(cnTrailing[1])
        if (parsedCn && parsedCn > 0) {
          matchedRaw = cnTrailing[0]
          amount = parsedCn
        }
      } else if (numTrailing) {
        matchedRaw = numTrailing[0]
        amount = Number(numTrailing[1])
      }
    }
  }

  if (!matchedRaw || !Number.isFinite(amount) || amount <= 0) return null

  const isSuicaTopup = /suica.*(?:儲值|加值|チャージ)|(?:儲值|加值|チャージ).*suica/i.test(text)

  // 擷取店家或說明
  let merchant = ''
  const merchMatch =
    text.match(/(?:於|在|商家|店名|消費地點)[:：\s]*([^\n，,。；;]{2,30})/) ||
    text.match(/(?:at|@)\s+([A-Za-z0-9\s\-&'.]{2,30})/i)
  if (merchMatch) {
    merchant = merchMatch[1].trim()
  } else {
    // 移除金額與常見前綴後取前 24 字當店家/備註
    merchant = text
      .replace(matchedRaw, '')
      .replace(/(?:信用卡|刷卡|消費|通知|記帳|花了|新台幣|台幣|日幣|日圓|円|塊錢|塊|元)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 24)
  }

  // 擷取末四碼或卡片標籤
  const cardMatch = text.match(/(?:末四碼|卡號|卡片)[:：\s]*(\d{4})/) || text.match(/\*{2,4}(\d{4})/)
  const paymentLabel = cardMatch ? `信用卡 ••••${cardMatch[1]}` : isSuicaTopup ? 'Suica 儲值' : ''

  return {
    amount,
    currency,
    merchant,
    category: isSuicaTopup ? '交通' : guessCategory(text),
    paymentLabel,
    occurredAt: nowIso,
    entryType: isSuicaTopup ? 'suica_topup' : 'expense',
  }
}

export async function findDuplicateId(
  db: D1Database,
  seat: number,
  opts: { id?: string; amount: number; currency: string; merchant: string; occurredAt: string; source: string }
): Promise<string | null> {
  if (opts.amount <= 0) return null
  const rows = await db
    .prepare(
      `SELECT id, amount, currency, merchant, occurred_at, source FROM personal_ledger
       WHERE seat=? AND amount=? AND currency=? AND id != ?
       ORDER BY occurred_at DESC LIMIT 20`
    )
    .bind(seat, opts.amount, opts.currency, opts.id || '')
    .all<{ id: string; amount: number; currency: string; merchant: string; occurred_at: string; source: string }>()

  const targetTs = Date.parse(opts.occurredAt) || Date.now()
  const normMerchant = (opts.merchant || '').trim().toLowerCase()

  for (const r of rows.results || []) {
    const rTs = Date.parse(r.occurred_at) || 0
    const diffMs = Math.abs(targetTs - rTs)
    // 10 分鐘內不同 source
    if (diffMs <= 10 * 60 * 1000 && r.source !== opts.source) {
      return r.id
    }
    // 7 天內同金額＋同商家
    if (normMerchant && r.merchant.trim().toLowerCase() === normMerchant && diffMs <= 7 * 24 * 60 * 60 * 1000) {
      return r.id
    }
  }
  return null
}

export async function resolveDefaultCurrency(db: D1Database, seat: number): Promise<'JPY' | 'TWD'> {
  const row = await db
    .prepare('SELECT travel_mode, travel_mode_end FROM personal_settings WHERE seat=?')
    .bind(seat)
    .first<{ travel_mode: number; travel_mode_end: string }>()
  if (!row || !row.travel_mode) return 'TWD'
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date())
  if (row.travel_mode_end && today > row.travel_mode_end) {
    // 到期自動關閉旅行模式
    await db.prepare('UPDATE personal_settings SET travel_mode=0 WHERE seat=?').bind(seat).run()
    return 'TWD'
  }
  return 'JPY'
}
