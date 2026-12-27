"use client"
import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertTriangle, Camera, Check, Copy, KeyRound, Plus, RefreshCw, Shield, Smartphone, Trash2, Upload, Wallet } from "lucide-react"
import { useAutoFx } from "./useFx"
import { parseExpenseText } from "@/lib/personal-parser"

type LedgerRow = {
  id: string
  seat: number
  status: "pending" | "confirmed"
  entry_type: "expense" | "suica_topup"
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

  const [subTab, setSubTab] = useState<"list" | "import" | "stats" | "shortcut">("list")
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
  const [entryType, setEntryType] = useState<"expense" | "suica_topup">("expense")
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
      setDefaultCurrency(data.defaultCurrency || "TWD")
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
      if (r.entry_type === "suica_topup") continue // Suica 儲值不算支出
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

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="inline" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div className="inline" style={{ gap: 6, alignItems: "center" }}>
          <Shield size={16} />
          <strong>個人記帳（僅自己可見）</strong>
        </div>
        <button
          type="button"
          className={settings.travelMode ? "primary" : "outline"}
          onClick={() => saveSettings({ travelMode: !settings.travelMode })}
        >
          {settings.travelMode ? `旅行模式：JPY（至 ${settings.travelModeEnd}）` : "台灣模式：TWD"}
        </button>
      </div>

      {/* 總覽卡片 */}
      <div className="personalStatsGrid">
        <div className="statPill personalStatsHero">
          <small>個人總花費</small>
          <strong style={{ whiteSpace: "nowrap" }}>NT$ {grandTotalTwd.toLocaleString()}</strong>
          <small style={{ opacity: 0.85, lineHeight: 1.4 }}>
            私帳 NT$ {personalSubtotalTwd.toLocaleString()} ＋ 團體自己份額 NT$ {sharedShareTwd.toLocaleString()}
          </small>
        </div>
        <div className="personalStatsRow">
          <div className="statPill">
            <small>Suica 餘額</small>
            <strong style={{ whiteSpace: "nowrap" }}>¥ {Math.round(settings.suicaBalanceJpy).toLocaleString()}</strong>
          </div>
          <div className="statPill">
            <small>預算剩餘</small>
            <strong style={{ whiteSpace: "nowrap" }}>{remainingBudget !== null ? `NT$ ${remainingBudget.toLocaleString()}` : "未設定"}</strong>
          </div>
        </div>
      </div>

      {extractInfo?.isBackup && (
        <div className="advice" style={{ borderColor: "#d97706" }}>
          <AlertTriangle size={14} /> 本次截圖使用 <strong>備援模型（Workers AI）</strong> 擷取，請核對金額後再確認入帳。
        </div>
      )}

      {/* 子分頁 */}
      <div className="inline" style={{ gap: 6, flexWrap: "wrap" }}>
        <button type="button" className={subTab === "list" ? "primary" : "outline"} onClick={() => setSubTab("list")}>
          帳本 {pending.length > 0 ? `(${pending.length} 待確認)` : ""}
        </button>
        <button type="button" className={subTab === "import" ? "primary" : "outline"} onClick={() => setSubTab("import")}>
          匯入 / 截圖
        </button>
        <button type="button" className={subTab === "stats" ? "primary" : "outline"} onClick={() => setSubTab("stats")}>
          統計 / 預算
        </button>
        <button type="button" className={subTab === "shortcut" ? "primary" : "outline"} onClick={() => setSubTab("shortcut")}>
          iOS 捷徑設定
        </button>
      </div>

      {subTab === "list" && (
        <div className="stack" style={{ gap: 12 }}>
          {/* 待確認清單 */}
          {pending.length > 0 && (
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
          <form onSubmit={addManual} className="stack" style={{ gap: 8, padding: 10, border: "1px solid var(--line)", borderRadius: 10 }}>
            <strong>新增個人記帳</strong>
            <div className="inline" style={{ gap: 6, flexWrap: "wrap" }}>
              <select value={entryType} onChange={(e) => setEntryType(e.target.value as "expense" | "suica_topup")}>
                <option value="expense">一般消費</option>
                <option value="suica_topup">Suica 儲值（轉入餘額，不算支出）</option>
              </select>
              {entryType === "expense" && (
                <select value={currency} onChange={(e) => setCurrency(e.target.value as "JPY" | "TWD")}>
                  <option value="JPY">JPY</option>
                  <option value="TWD">TWD</option>
                </select>
              )}
              <input type="number" step="any" placeholder="金額" value={amount} onChange={(e) => setAmount(e.target.value)} required style={{ width: 100 }} />
              {entryType === "expense" && (
                <>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input type="text" placeholder="店家 / 備註" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
                  <input type="text" placeholder="付款方式（如 Suica / 信用卡 1234）" value={paymentLabel} onChange={(e) => setPaymentLabel(e.target.value)} />
                  {currency === "JPY" && (
                    <input type="number" placeholder="實際 TWD（選填覆寫）" value={twdOverride} onChange={(e) => setTwdOverride(e.target.value)} style={{ width: 150 }} />
                  )}
                </>
              )}
            </div>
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
            <strong>已入帳明細（{confirmed.length} 筆）</strong>
            {loading && <small>載入中…</small>}
            {confirmed.map((r) => (
              <div key={r.id} className="lineItem" style={{ justifyContent: "space-between" }}>
                <div>
                  <strong>{r.merchant || r.category}</strong>
                  <small style={{ display: "block" }}>
                    {r.occurred_at.slice(0, 16).replace("T", " ")} · {r.category} · {r.payment_label || "未標記"}
                    {r.entry_type === "suica_topup" ? " · [Suica 儲值]" : ""}
                  </small>
                </div>
                <div className="inline" style={{ gap: 8, alignItems: "center" }}>
                  <span>
                    {r.currency} {r.amount.toLocaleString()}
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
            <input type="number" placeholder="個人預算 (TWD)" value={budgetInput} onChange={(e) => setBudgetInput(e.target.value)} style={{ width: 140 }} />
            <button type="button" className="primary" onClick={() => saveSettings({ budgetTwd: Number(budgetInput) || 0 })}>
              儲存預算
            </button>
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
