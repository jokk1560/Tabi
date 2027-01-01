"use client"
import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertTriangle, Camera, Check, Copy, KeyRound, Plus, RefreshCw, Shield, Smartphone, Trash2, Upload, Wallet } from "lucide-react"
import { useAutoFx } from "./useFx"
import { parseExpenseText } from "@/lib/personal-parser"

type LedgerRow = {
  id: string
  seat: number
  status: "pending" | "confirmed"
  entry_type: "expense" | "suica_topup" | "income"
  attribution?: string
  sub_attribution?: string
  source: string
  occurred_at: string
  amount: number
  currency: "JPY" | "TWD"
  twd_override: number | null
  category: string
  merchant: string
  note: string
  payment_label: string
  raw_text: string
  incomplete: number
  duplicate_of: string | null
}

type Settings = {
  budgetTwd: number
  travelMode: boolean
  travelModeEnd: string
  suicaBalanceJpy: number
  hasImportToken: boolean
  tokenUpdatedAt: string | null
}

const CATEGORIES = ["餐飲", "交通", "購物", "住宿", "門票", "其他"]
const ATTRIBUTIONS = ["個人", "公司", "另一半", "小孩", "朋友", "同事", "兄弟", "閨蜜", "家人"]
type Recurring = { id: string; title: string; amount: number; currency: string; direction: string; attribution: string; sub_attribution: string; category: string; day_of_month: number; active: number }
type Sub = { id: string; attribution: string; name: string }
function evalCalc(expr: string): number | null {
  if (!/^[0-9+\-*/.() ]+$/.test(expr)) return null
  try { const v = Function(`"use strict";return (${expr})`)(); return Number.isFinite(v) ? Math.round(v * 100) / 100 : null } catch { return null }
}

export function PersonalLedger({
  me,
  offline,
  onToast,
  onShareToGroup,
  sharedMyCostTwd = 0,
}: {
  me: number
  offline: boolean
  onToast: (msg: string) => void
  onShareToGroup?: (item: { title: string; amount: number; currency: "JPY" | "TWD" }) => void
  sharedMyCostTwd?: number
}) {
  const fx = useAutoFx(true)
  const jpyToTwd = Number(fx?.rate) || 0.205

  const [subTab, setSubTab] = useState<"list" | "import" | "stats" | "shortcut" | "recurring">("list")
  const [loading, setLoading] = useState(true)
  const [confirmed, setConfirmed] = useState<LedgerRow[]>([])
  const [pending, setPending] = useState<LedgerRow[]>([])
  const [settings, setSettings] = useState<Settings>({
    budgetTwd: 0,
    travelMode: false,
    travelModeEnd: "2027-01-21",
    suicaBalanceJpy: 0,
    hasImportToken: false,
    tokenUpdatedAt: null,
  })
  const [defaultCurrency, setDefaultCurrency] = useState<"JPY" | "TWD">("TWD")

  // 手動記帳表單
  const [entryType, setEntryType] = useState<"expense" | "suica_topup" | "income">("expense")
  const [amount, setAmount] = useState("")
  const [currency, setCurrency] = useState<"JPY" | "TWD">("JPY")
  const [twdOverride, setTwdOverride] = useState("")
  const [category, setCategory] = useState("餐飲")
  const [merchant, setMerchant] = useState("")
  const [paymentLabel, setPaymentLabel] = useState("")
  const [alsoGroup, setAlsoGroup] = useState(false)

  // 匯入狀態
  const [pasteText, setPasteText] = useState("")
  const [csvText, setCsvText] = useState("")
  const [extractInfo, setExtractInfo] = useState<{ provider: string; isBackup: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [newToken, setNewToken] = useState<string | null>(null)
  const [budgetInput, setBudgetInput] = useState("")
  const [recurring, setRecurring] = useState<Recurring[]>([])
  const [subs, setSubs] = useState<Sub[]>([])
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list")
  const [search, setSearch] = useState("")
  const [attrFilter, setAttrFilter] = useState("全部")
  const [attribution, setAttribution] = useState("個人")
  const [subAttribution, setSubAttribution] = useState("")
  const [newSub, setNewSub] = useState("")
  const [calc, setCalc] = useState("")
  const [showCalc, setShowCalc] = useState(false)
  const [recForm, setRecForm] = useState({ title: "", amount: "", day: "1", direction: "expense", attribution: "個人" })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/personal/ledger", { cache: "no-store" })
      if (!res.ok) throw new Error("載入失敗")
      const data = (await res.json()) as any
      setConfirmed(data.confirmed || [])
      setPending(data.pending || [])
      setSettings(data.settings)
      setBudgetInput(String(data.settings?.budgetTwd || ""))
      setRecurring(data.recurring || []); setSubs(data.subs || []); setDefaultCurrency(data.defaultCurrency || "TWD")
      setCurrency(data.defaultCurrency || "TWD")
    } catch {
      onToast("無法載入個人記帳（請確認已登入席位）")
    } finally {
      setLoading(false)
    }
  }, [onToast])

  useEffect(() => {
    if (me >= 0) load()
  }, [me, load])

  const toTwd = useCallback(
    (r: LedgerRow) => {
      if (r.twd_override !== null && Number.isFinite(r.twd_override)) return r.twd_override
      return r.currency === "TWD" ? r.amount : Math.round(r.amount * jpyToTwd)
    },
    [jpyToTwd]
  )

  const stats = useMemo(() => {
    let totalTwd = 0
    const byDay: Record<string, number> = {}
    const byCat: Record<string, number> = {}
    const byPay: Record<string, number> = {}
    for (const r of confirmed) {
      if (r.entry_type === "suica_topup" || r.entry_type === "income") continue
      const twd = toTwd(r)
      totalTwd += twd
      const day = (r.occurred_at || "").slice(0, 10) || "未知日期"
      byDay[day] = (byDay[day] || 0) + twd
      byCat[r.category || "其他"] = (byCat[r.category || "其他"] || 0) + twd
      const pay = r.payment_label || "未標記"
      byPay[pay] = (byPay[pay] || 0) + twd
    }
    return { totalTwd, byDay, byCat, byPay }
  }, [confirmed, toTwd])

  const monthStats = useMemo(() => {
    const now = new Date(); const ym = now.toISOString().slice(0, 7); const today = now.toISOString().slice(0, 10)
    let spend = 0, income = 0, todaySpend = 0; const byAttr: Record<string, number> = {}
    for (const r of confirmed) {
      if (!(r.occurred_at || "").startsWith(ym)) continue
      const twd = toTwd(r)
      if (r.entry_type === "income") income += twd
      else if (r.entry_type !== "suica_topup") { spend += twd; if ((r.occurred_at || "").startsWith(today)) todaySpend += twd; const a = r.attribution || "個人"; byAttr[a] = (byAttr[a] || 0) + twd }
    }
    const dayOfMonth = now.getDate()
    return { spend, income, todaySpend, avg: Math.round(spend / Math.max(1, dayOfMonth)), balance: income - spend, byAttr, ym }
  }, [confirmed, toTwd])
  const filtered = confirmed.filter((r) => {
    if (attrFilter !== "全部" && (r.attribution || "個人") !== attrFilter) return false
    if (search && !`${r.merchant} ${r.category} ${r.note} ${r.sub_attribution || ""} ${r.payment_label}`.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })
  async function postAction(body: any, msg: string) {
    const res = await fetch("/api/personal/ledger", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => ({}))) as any
    if (!res.ok) return onToast(data.error || "操作失敗")
    onToast(msg); await load()
  }
  async function addManual(e: React.FormEvent) {
    e.preventDefault()
    const num = Number(amount)
    if (!Number.isFinite(num) || num <= 0) return onToast("請輸入大於 0 的金額")
    setBusy(true)
    try {
      const res = await fetch("/api/personal/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "confirmed",
          entryType,
          source: "manual",
          amount: num,
          currency: entryType === "suica_topup" ? "JPY" : currency,
          twdOverride: twdOverride ? Number(twdOverride) : null,
          category: entryType === "suica_topup" ? "交通" : category,
          merchant: merchant.trim() || (entryType === "suica_topup" ? "Suica 儲值" : ""),
          paymentLabel: entryType === "suica_topup" ? "Suica 儲值" : paymentLabel.trim(),
          attribution, subAttribution,
          note: subAttribution ? `${attribution}·${subAttribution}` : "",
        }),
      })
      const data = (await res.json()) as any
      if (!res.ok) return onToast(data.error || "新增失敗")
      if (alsoGroup && entryType === "expense" && onShareToGroup) {
        onShareToGroup({ title: merchant.trim() || category, amount: num, currency })
      }
      setAmount("")
      setMerchant("")
      setTwdOverride("")
      setAlsoGroup(false)
      onToast("已記帳")
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function confirmPending(ids: string[]) {
    setBusy(true)
    try {
      const res = await fetch("/api/personal/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", ids }),
      })
      const data = (await res.json()) as any
      if (!res.ok) return onToast(data.error || "確認失敗")
      onToast(`已確認入帳 ${ids.length} 筆`)
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function patchItem(id: string, patch: Partial<LedgerRow>) {
    await fetch("/api/personal/ledger", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    })
    await load()
  }

  async function deleteItem(id: string) {
    await fetch(`/api/personal/ledger?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    await load()
  }

  async function mergeDuplicate(keepId: string, dropId: string) {
    await fetch("/api/personal/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "merge", keepId, dropId }),
    })
    onToast("已合併重複項目")
    await load()
  }

  async function handlePasteImport() {
    const lines = pasteText.split(/\n+/).map((l) => l.trim()).filter(Boolean)
    if (!lines.length) return onToast("請貼上消費通知文字")
    const items = lines.map((line) => {
      const p = parseExpenseText(line, defaultCurrency)
      return p || { amount: 0, currency: defaultCurrency, merchant: line.slice(0, 30), category: "其他", paymentLabel: "", entryType: "expense", occurredAt: new Date().toISOString() }
    })
    setBusy(true)
    try {
      const res = await fetch("/api/personal/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "paste", items }),
      })
      if (!res.ok) return onToast("匯入失敗")
      setPasteText("")
      onToast(`已送入待確認（${items.length} 筆）`)
      setSubTab("list")
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function handleCsvImport() {
    const lines = csvText.split(/\n+/).map((l) => l.trim()).filter(Boolean)
    if (!lines.length) return onToast("請貼上 CSV 內容")
    const items = lines
      .filter((l, idx) => !(idx === 0 && /日期|date|金額|amount/i.test(l)))
      .map((l) => {
        const cols = l.split(",").map((c) => c.trim().replace(/^"|"$/g, ""))
        const amt = Number((cols[1] || "0").replace(/[^0-9.]/g, "")) || 0
        return {
          occurredAt: cols[0] || new Date().toISOString(),
          amount: amt,
          merchant: cols[2] || "",
          currency: /twd|nt/i.test(cols[3] || "") ? "TWD" : defaultCurrency,
          paymentLabel: cols[4] || "",
        }
      })
    setBusy(true)
    try {
      const res = await fetch("/api/personal/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "csv", items }),
      })
      if (!res.ok) return onToast("CSV 匯入失敗")
      setCsvText("")
      onToast(`CSV 已送入待確認（${items.length} 筆）`)
      setSubTab("list")
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function handleScreenshot(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    setExtractInfo(null)
    try {
      const res = await fetch("/api/personal/extract", {
        method: "POST",
        headers: { "Content-Type": file.type || "image/png" },
        body: file,
      })
      const data = (await res.json()) as any
      if (!res.ok) return onToast(data.error || "截圖辨識失敗")
      setExtractInfo({ provider: data.provider, isBackup: Boolean(data.isBackup) })
      onToast(`截圖擷取 ${data.count} 筆進待確認${data.isBackup ? "（備援模型）" : ""}`)
      setSubTab("list")
      await load()
    } finally {
      setBusy(false)
      e.target.value = ""
    }
  }

  async function saveSettings(next: Partial<Settings>) {
    const merged = { ...settings, ...next }
    setSettings(merged)
    await fetch("/api/personal/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_settings", ...merged }),
    })
    onToast("設定已儲存")
    await load()
  }

  async function rotateToken() {
    const res = await fetch("/api/personal/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "rotate_token" }),
    })
    const data = (await res.json()) as any
    if (data.token) {
      setNewToken(data.token)
      onToast("已產生新匯入 Token（舊 Token 已失效）")
      await load()
    }
  }

  async function revokeToken() {
    await fetch("/api/personal/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke_token" }),
    })
    setNewToken(null)
    onToast("已撤銷匯入 Token")
    await load()
  }

  if (me < 0) return <p className="advice">請先登入旅伴席位以使用個人記帳。</p>

  const personalSubtotalTwd = stats.totalTwd
  const sharedShareTwd = Math.round(sharedMyCostTwd || 0)
  const grandTotalTwd = personalSubtotalTwd + sharedShareTwd
  const remainingBudget = settings.budgetTwd > 0 ? settings.budgetTwd - grandTotalTwd : null

  const budgetLeft = settings.budgetTwd > 0 ? settings.budgetTwd - monthStats.spend : null
  return (
    <div className="stack ledgerDark" style={{ gap: 12 }}>
      <div className="inline" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div className="inline" style={{ gap: 6, alignItems: "center" }}><Shield size={16} /><strong>記帳系統（僅自己可見）</strong></div>
        <button type="button" className={settings.travelMode ? "primary" : "outline"} onClick={() => saveSettings({ travelMode: !settings.travelMode })}>
          {settings.travelMode ? `旅行模式：JPY（至 ${settings.travelModeEnd}）` : "台灣模式：TWD"}
        </button>
      </div>
      <div className="ledgerHero">
        <small>本月總消費</small>
        <div className="ledgerHeroAmt">NT${monthStats.spend.toLocaleString()}</div>
        <div className="ledgerHeroGrid">
          <span><small>平均每天</small>NT${monthStats.avg.toLocaleString()}</span>
          <span><small>今日支出</small>NT${monthStats.todaySpend.toLocaleString()}</span>
          <span><small>本月收入</small>NT${monthStats.income.toLocaleString()}</span>
          <span><small>本月收支</small><b style={{ color: monthStats.balance < 0 ? "#f0a3a3" : "#9fe8b1" }}>{monthStats.balance < 0 ? "-" : "+"}NT${Math.abs(monthStats.balance).toLocaleString()}</b></span>
          <span><small>預算剩餘 ›</small>{budgetLeft !== null ? `${budgetLeft < 0 ? "-" : "+"}NT$${Math.abs(budgetLeft).toLocaleString()}` : "未設定"}</span>
          <span><small>Suica 餘額</small>¥{Math.round(settings.suicaBalanceJpy).toLocaleString()}</span>
        </div>
        <small className="ledgerHeroFoot">{Object.entries(monthStats.byAttr).map(([k, v]) => `${k} NT$${v.toLocaleString()}`).join(" · ") || "本月尚無支出"} · 私帳＋團體份額 NT${grandTotalTwd.toLocaleString()}</small>
      </div>
      {extractInfo?.isBackup && (
        <div className="advice" style={{ borderColor: "#d97706" }}>
          <AlertTriangle size={14} /> 本次截圖使用 <strong>備援模型（Workers AI）</strong> 擷取，請核對金額後再確認入帳。
        </div>
      )}
      <div className="ledgerNav">
        <button type="button" className={subTab === "list" ? "on" : ""} onClick={() => setSubTab("list")}>帳本{pending.length ? ` (${pending.length})` : ""}</button>
        <button type="button" className={subTab === "import" ? "on" : ""} onClick={() => setSubTab("import")}>匯入</button>
        <button type="button" className="ledgerPlus" aria-label="記一筆" onClick={() => { setSubTab("list"); setTimeout(() => document.getElementById("ledger-add")?.scrollIntoView({ behavior: "smooth" }), 50) }}>+</button>
        <button type="button" className={subTab === "stats" ? "on" : ""} onClick={() => setSubTab("stats")}>圖表分析</button>
        <button type="button" className={subTab === "recurring" ? "on" : ""} onClick={() => setSubTab("recurring")}>固定收支</button>
        <button type="button" className={subTab === "shortcut" ? "on" : ""} onClick={() => setSubTab("shortcut")}>捷徑</button>
      </div>
      {subTab === "list" && (
        <div className="stack" style={{ gap: 12 }}>
          <div className="inline" style={{ gap: 8, flexWrap: "wrap" }}>
            <div className="ledgerToggle">
              <button type="button" className={viewMode === "calendar" ? "on" : ""} onClick={() => setViewMode("calendar")}>月曆</button>
              <button type="button" className={viewMode === "list" ? "on" : ""} onClick={() => setViewMode("list")}>清單</button>
            </div>
            <input type="search" placeholder="搜尋..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1, minWidth: 120 }} />
          </div>
          <div className="ledgerChips">
            {["全部", ...ATTRIBUTIONS, "待確認"].map((a) => (
              <button key={a} type="button" className={attrFilter === a ? "on" : ""} onClick={() => setAttrFilter(a)}>{a}{a === "待確認" && pending.length ? ` ${pending.length}` : ""}</button>
            ))}
          </div>
          {viewMode === "calendar" && (() => {
            const now = new Date(); const y = now.getFullYear(), m = now.getMonth()
            const days = new Date(y, m + 1, 0).getDate(); const first = new Date(y, m, 1).getDay()
            const cells = [...Array(first).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)]
            return <div className="ledgerCal">{["日","一","二","三","四","五","六"].map((d) => <small key={d}>{d}</small>)}
              {cells.map((d, i) => {
                const dateStr = d ? `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}` : ""
                const daySpend = d ? confirmed.filter((r) => (r.occurred_at || "").startsWith(dateStr) && r.entry_type === "expense").reduce((a, r) => a + toTwd(r), 0) : 0
                const rec = d ? recurring.filter((r) => r.active && r.day_of_month === d) : []
                return <div key={i} className={d === now.getDate() ? "today" : ""}>{d || ""}{daySpend > 0 && <small>-{daySpend.toLocaleString()}</small>}{rec.map((r) => <small key={r.id} className="rec">{r.direction === "income" ? "+" : "-"}{r.title}</small>)}</div>
              })}</div>
          })()}
          {/* 待確認清單 */}
          {pending.length > 0 && (attrFilter === "全部" || attrFilter === "待確認") && (
            <div className="stack" style={{ gap: 8, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
              <div className="inline" style={{ justifyContent: "space-between" }}>
                <strong>待確認匯入（{pending.length} 筆）</strong>
                <button type="button" className="primary" disabled={busy} onClick={() => confirmPending(pending.filter((p) => p.amount > 0).map((p) => p.id))}>
                  <Check size={14} /> 全部確認入帳
                </button>
              </div>
              {pending.map((p) => (
                <div key={p.id} className="seatCard" style={{ padding: 10, flexDirection: "column", alignItems: "stretch", gap: 6 }}>
                  <div className="inline" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                    <span>
                      <strong>{p.currency}</strong> {p.amount.toLocaleString()} · {p.merchant || "(未填商家)"}
                      {p.entry_type === "suica_topup" && " [Suica 儲值]"}
                    </span>
                    <small>{p.source} · {p.occurred_at.slice(0, 16).replace("T", " ")}</small>
                  </div>
                  {p.raw_text && (
                    <small style={{ color: "var(--muted)", wordBreak: "break-word" }}>
                      原文：{p.raw_text}
                    </small>
                  )}
                  {(p.incomplete === 1 || p.amount <= 0 || !p.merchant) && (
                    <small style={{ color: "#d97706" }}>欄位不完整：請補齊金額或商家後再確認</small>
                  )}
                  {p.duplicate_of && (
                    <div className="inline" style={{ gap: 6, alignItems: "center" }}>
                      <small style={{ color: "#dc2626" }}>疑似重複</small>
                      <button type="button" className="outline" onClick={() => mergeDuplicate(p.duplicate_of!, p.id)}>
                        一鍵合併（保留舊筆）
                      </button>
                    </div>
                  )}
                  <div className="inline" style={{ gap: 6, flexWrap: "wrap" }}>
                    <select value={p.currency} onChange={(e) => patchItem(p.id, { currency: e.target.value as "JPY" | "TWD" })}>
                      <option value="JPY">JPY</option>
                      <option value="TWD">TWD</option>
                    </select>
                    <input
                      type="number"
                      style={{ width: 90 }}
                      defaultValue={p.amount}
                      onBlur={(e) => {
                        const v = Number(e.target.value)
                        if (v !== p.amount) patchItem(p.id, { amount: v })
                      }}
                    />
                    <input
                      type="text"
                      placeholder="商家/說明"
                      defaultValue={p.merchant}
                      onBlur={(e) => {
                        if (e.target.value !== p.merchant) patchItem(p.id, { merchant: e.target.value })
                      }}
                    />
                    <button type="button" className="primary" disabled={busy || p.amount <= 0} onClick={() => confirmPending([p.id])}>
                      確認入帳
                    </button>
                    <button type="button" className="outline" onClick={() => deleteItem(p.id)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 手動記帳 */}
          <form id="ledger-add" onSubmit={addManual} className="stack" style={{ gap: 8, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <strong>新增個人記帳</strong>
            <div className="inline" style={{ gap: 6, flexWrap: "wrap" }}>
              <select value={entryType} onChange={(e) => setEntryType(e.target.value as "expense" | "suica_topup" | "income")}>
                <option value="expense">支出</option><option value="income">收入</option>
                <option value="suica_topup">Suica 儲值（轉入餘額，不算支出）</option>
              </select>
              {entryType === "expense" && (
                <select value={currency} onChange={(e) => setCurrency(e.target.value as "JPY" | "TWD")}>
                  <option value="JPY">JPY</option>
                  <option value="TWD">TWD</option>
                </select>
              )}
              <input type="number" step="any" placeholder="金額" value={amount} onChange={(e) => setAmount(e.target.value)} required style={{ width: 100 }} />
              <button type="button" className="outline" onClick={() => setShowCalc(!showCalc)}>計算鍵盤</button>
              {entryType === "expense" && (
                <>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={attribution} onChange={(e) => { setAttribution(e.target.value); setSubAttribution("") }}>
                    {ATTRIBUTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                  <select value={subAttribution} onChange={(e) => setSubAttribution(e.target.value)}>
                    <option value="">小分類（選填）</option>
                    {subs.filter((x) => x.attribution === attribution).map((x) => <option key={x.id} value={x.name}>{x.name}</option>)}
                  </select>
                  <span className="inline" style={{ gap: 4 }}>
                    <input type="text" placeholder={`新增${attribution}小分類`} value={newSub} onChange={(e) => setNewSub(e.target.value)} style={{ width: 130 }} />
                    <button type="button" className="outline" onClick={async () => { if (newSub.trim()) { await postAction({ action: "add_sub", attribution, name: newSub.trim() }, "小分類已新增"); setSubAttribution(newSub.trim()); setNewSub("") } }}>新增</button>
                  </span>
                  <input type="text" placeholder="店家 / 備註" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
                  <input type="text" placeholder="付款方式（如 Suica / 信用卡 1234）" value={paymentLabel} onChange={(e) => setPaymentLabel(e.target.value)} />
                  {currency === "JPY" && (
                    <input type="number" placeholder="實際 TWD（選填覆寫）" value={twdOverride} onChange={(e) => setTwdOverride(e.target.value)} style={{ width: 150 }} />
                  )}
                </>
              )}
            </div>
            {showCalc && (
              <div className="ledgerCalc">
                <div className="ledgerCalcExpr">{calc || "0"}{evalCalc(calc) !== null && calc ? ` = ${evalCalc(calc)}` : ""}</div>
                {["7","8","9","÷","4","5","6","×","1","2","3","-","0",".","⌫","+"].map((k) => (
                  <button key={k} type="button" onClick={() => setCalc(k === "⌫" ? calc.slice(0, -1) : calc + (k === "÷" ? "/" : k === "×" ? "*" : k))}>{k}</button>
                ))}
                <button type="button" onClick={() => setCalc("")}>清除</button>
                <button type="button" className="on" onClick={() => { const v = evalCalc(calc); if (v !== null && v > 0) { setAmount(String(v)); setShowCalc(false) } else onToast("算式無效") }}>帶入金額</button>
              </div>
            )}
            <div className="inline" style={{ justifyContent: "space-between", alignItems: "center" }}>
              {entryType === "expense" && onShareToGroup ? (
                <label className="inline" style={{ gap: 6, fontSize: 13 }}>
                  <input type="checkbox" checked={alsoGroup} onChange={(e) => setAlsoGroup(e.target.checked)} />
                  同時記一筆到公帳
                </label>
              ) : <span />}
              <button type="submit" className="primary" disabled={busy || offline}>
                <Plus size={14} /> 記帳
              </button>
            </div>
          </form>

          {/* 已入帳明細 */}
          <div className="stack" style={{ gap: 6 }}>
            <strong>已入帳明細（{filtered.length} 筆）</strong>
            {loading && <small>載入中…</small>}
            {filtered.map((r) => (
              <div key={r.id} className="lineItem" style={{ justifyContent: "space-between" }}>
                <div>
                  <strong>{r.merchant || r.category}</strong>
                  <small style={{ display: "block" }}>
                    {r.occurred_at.slice(0, 16).replace("T", " ")} · {r.category} · {r.attribution || "個人"}{r.sub_attribution ? `·${r.sub_attribution}` : ""} · {r.payment_label || "未標記"}
                    {r.entry_type === "suica_topup" ? " · [Suica 儲值]" : ""}
                  </small>
                </div>
                <div className="inline" style={{ gap: 8, alignItems: "center" }}>
                  <span>
                    {r.entry_type === "income" ? "+" : "-"}{r.currency} {r.amount.toLocaleString()}
                    {r.currency === "JPY" && r.entry_type === "expense" && <small> (≈ NT${toTwd(r)})</small>}
                  </span>
                  <button type="button" className="outline" onClick={() => deleteItem(r.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "import" && (
        <div className="stack" style={{ gap: 12 }}>
          <div className="stack" style={{ gap: 6, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <strong><Camera size={14} /> 截圖匯入（信用卡明細 / Suica 消費紀錄）</strong>
            <small>使用 Gemini 視覺擷取（失敗自動切換 Workers AI 備援），結果進待確認清單。</small>
            <input type="file" accept="image/jpeg,image/png" disabled={busy || offline} onChange={handleScreenshot} />
          </div>

          <div className="stack" style={{ gap: 6, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <strong>貼上消費通知文字</strong>
            <textarea rows={3} placeholder="貼上信用卡簡訊、Email 或 App 通知文字（每行一筆）" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
            <button type="button" className="primary" disabled={busy} onClick={handlePasteImport}>
              <Upload size={14} /> 解析並送入待確認
            </button>
          </div>

          <div className="stack" style={{ gap: 6, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <strong>CSV 匯入（格式：日期,金額,店家,幣別,付款方式）</strong>
            <textarea rows={3} placeholder="2027-01-15,1200,一蘭拉麵,JPY,Suica" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
            <button type="button" className="outline" disabled={busy} onClick={handleCsvImport}>
              匯入 CSV 至待確認
            </button>
          </div>
        </div>
      )}

      {subTab === "stats" && (
        <div className="stack" style={{ gap: 12 }}>
          <div className="inline" style={{ gap: 8, alignItems: "center" }}>
            <Wallet size={16} />
            <input type="number" placeholder="每月預算 (TWD)" value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} style={{ width: 140 }} />
            <button type="button" className="primary" onClick={() => saveSettings({ budgetTwd: Number(budgetInput) || 0 })}>
              儲存預算
            </button>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <strong>本月歸屬小計（花在誰身上）</strong>
            {Object.entries(monthStats.byAttr).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
              <div key={k}><div className="lineItem" style={{ justifyContent: "space-between" }}><span>{k}</span><strong>NT$ {v.toLocaleString()}</strong></div>
              <div className="ledgerBar"><i style={{ width: `${monthStats.spend ? Math.round(v / monthStats.spend * 100) : 0}%` }} /></div></div>
            ))}
            {subs.length > 0 && <small>小分類：{subs.map((x) => `${x.attribution}·${x.name}`).join("、")}</small>}
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <strong>分類小計 (TWD)</strong>
            {Object.entries(stats.byCat).map(([k, v]) => (
              <div key={k} className="lineItem" style={{ justifyContent: "space-between" }}>
                <span>{k}</span><strong>NT$ {v.toLocaleString()}</strong>
              </div>
            ))}
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <strong>付款方式小計 (TWD)</strong>
            {Object.entries(stats.byPay).map(([k, v]) => (
              <div key={k} className="lineItem" style={{ justifyContent: "space-between" }}>
                <span>{k}</span><strong>NT$ {v.toLocaleString()}</strong>
              </div>
            ))}
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <strong>每日小計 (TWD)</strong>
            {Object.entries(stats.byDay).map(([k, v]) => (
              <div key={k} className="lineItem" style={{ justifyContent: "space-between" }}>
                <span>{k}</span><strong>NT$ {v.toLocaleString()}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "recurring" && (
        <div className="stack" style={{ gap: 12 }}>
          <strong>固定收支（每月預定日顯示於月曆）</strong>
          <div className="inline" style={{ gap: 6, flexWrap: "wrap" }}>
            <input type="text" placeholder="名稱（房租/保險/訂閱）" value={recForm.title} onChange={(e) => setRecForm({ ...recForm, title: e.target.value })} />
            <input type="number" placeholder="金額 TWD" value={recForm.amount} onChange={(e) => setRecForm({ ...recForm, amount: e.target.value })} style={{ width: 110 }} />
            <label>每月 <input type="number" min={1} max={31} value={recForm.day} onChange={(e) => setRecForm({ ...recForm, day: e.target.value })} style={{ width: 60 }} /> 日</label>
            <select value={recForm.direction} onChange={(e) => setRecForm({ ...recForm, direction: e.target.value })}><option value="expense">支出</option><option value="income">收入</option></select>
            <select value={recForm.attribution} onChange={(e) => setRecForm({ ...recForm, attribution: e.target.value })}>{ATTRIBUTIONS.map((a) => <option key={a} value={a}>{a}</option>)}</select>
            <button type="button" className="primary" onClick={async () => { await postAction({ action: "save_recurring", title: recForm.title, amount: Number(recForm.amount), dayOfMonth: Number(recForm.day), direction: recForm.direction, attribution: recForm.attribution, currency: "TWD" }, "固定收支已儲存"); setRecForm({ ...recForm, title: "", amount: "" }) }}>新增</button>
          </div>
          {recurring.map((r) => (
            <div key={r.id} className="lineItem" style={{ justifyContent: "space-between" }}>
              <span>每月 {r.day_of_month} 日 · {r.title} · {r.attribution}</span>
              <span className="inline" style={{ gap: 6 }}>
                <strong>{r.direction === "income" ? "+" : "-"}{r.currency} {r.amount.toLocaleString()}</strong>
                <button type="button" className="outline" onClick={() => postAction({ status: "confirmed", entryType: r.direction === "income" ? "income" : "expense", source: "recurring", amount: r.amount, currency: r.currency, merchant: r.title, category: r.category, attribution: r.attribution, subAttribution: r.sub_attribution }, "已入帳本月固定收支")}>入帳</button>
                <button type="button" className="outline" onClick={() => postAction({ action: "delete_recurring", id: r.id }, "已刪除")}><Trash2 size={14} /></button>
              </span>
            </div>
          ))}
          {!recurring.length && <small>尚無固定收支，先新增房租、保險或訂閱。</small>}
        </div>
      )}
      {subTab === "shortcut" && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="stack" style={{ gap: 6, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <strong><KeyRound size={14} /> 個人匯入 Token（僅限本人使用）</strong>
            <small>狀態：{settings.hasImportToken ? `已啟用（更新於 ${settings.tokenUpdatedAt?.slice(0, 10)}）` : "尚未產生"}</small>
            <div className="inline" style={{ gap: 8 }}>
              <button type="button" className="primary" onClick={rotateToken}>
                <RefreshCw size={14} /> {settings.hasImportToken ? "撤銷並重產 Token" : "產生 Token"}
              </button>
              {settings.hasImportToken && (
                <button type="button" className="outline" onClick={revokeToken}>撤銷 Token</button>
              )}
            </div>
            {newToken && (
              <div className="inline" style={{ gap: 6, alignItems: "center", background: "var(--soft)", padding: 8, borderRadius: 6 }}>
                <code style={{ fontSize: 12, wordBreak: "break-all" }}>{newToken}</code>
                <button type="button" className="outline" onClick={() => { navigator.clipboard.writeText(newToken); onToast("已複製 Token") }}>
                  <Copy size={14} />
                </button>
              </div>
            )}
          </div>

          <div className="stack" style={{ gap: 6, padding: 10, border: "1px solid var(--line)", borderRadius: 10, fontSize: 13 }}>
            <strong><Smartphone size={14} /> iOS 捷徑設定步驟</strong>
            <p>端點：<code>POST {typeof window !== "undefined" ? window.location.origin : ""}/api/personal/import</code></p>
            <p>Header：<code>Authorization: Bearer &lt;你的Token&gt;</code></p>
            <p>1. <strong>Apple Pay / Wallet 交易自動化</strong>：捷徑 → 自動化 → 交易 → 選擇卡片 → 取得 URL 內容（POST JSON：<code>{`{"source":"wallet_tap","amount":金額,"merchant":"商家","paymentLabel":"卡片名"}`}</code>）。</p>
            <p>2. <strong>銀行推播通知</strong>：銀行 App 開推播並調低門檻 → 捷徑自動化選該銀行 App 通知 → POST <code>{`{"source":"bank_notification","title":"標題","body":"內文"}`}</code>（解析不到金額會自動忽略）。</p>
            <p>3. <strong>語音「記帳」</strong>：新增捷徑「記帳」→ 聽寫文字（Dictate Text）→ POST <code>{`{"source":"voice","text":"聽寫內容"}`}</code>。</p>
            <p>4. <strong>Suica 消費</strong>：每晚打開 Suica App 截圖消費紀錄，到「匯入 / 截圖」上傳即可逐筆入帳並自動扣減餘額。</p>
          </div>
        </div>
      )}
    </div>
  )
}
