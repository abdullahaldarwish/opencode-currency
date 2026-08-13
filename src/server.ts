import path from "node:path"
import { promises as fs } from "node:fs"

type CurrencyOptions = {
  base?: string
  currency?: string
  decimals?: number
  refreshMs?: number
  symbol?: string
  endpoints?: string[]
}

const DEFAULT_ENDPOINTS = (base: string) => [
  `https://open.er-api.com/v6/latest/${base}`,
  `https://api.exchangerate-api.com/v4/latest/${base}`,
  `https://api.frankfurter.dev/v1/latest?base=${base}`,
]

const RETRY_MS = 60_000
const FETCH_TIMEOUT_MS = 8_000
const VALID_CODE = /^[A-Z]{3}$/

const server = async (
  input: { directory?: string } & Record<string, unknown>,
  options: CurrencyOptions = {},
) => {
  const base = (options.base ?? "USD").toUpperCase()
  const decimals = options.decimals ?? 2
  const refreshMs = options.refreshMs ?? 60 * 60 * 1000
  const endpoints = options.endpoints ?? DEFAULT_ENDPOINTS(base)
  const symbolLabel = () => options.symbol ?? currency

  const directory = input.directory ?? process.cwd()
  const settingsPath = path.join(directory, ".opencode", "currency.json")

  let currency = options.currency ? options.currency.trim().toUpperCase() : ""

  let settingsMtime = 0
  const syncCurrency = async () => {
    try {
      const stat = await fs.stat(settingsPath)
      const mtime = Math.floor(stat.mtimeMs)
      if (mtime === settingsMtime) return
      settingsMtime = mtime
      const raw = await fs.readFile(settingsPath, "utf8")
      const data = JSON.parse(raw) as { currency?: string }
      const code = typeof data?.currency === "string" ? data.currency.trim().toUpperCase() : ""
      if (VALID_CODE.test(code)) currency = code
    } catch {}
  }

  await syncCurrency()

  let rate: number | null = null
  let rateCurrency: string | null = null
  let fetchedAt = 0
  let lastAttempt = 0
  let inflight: Promise<number | null> | null = null

  const fetchRate = async (): Promise<number | null> => {
    for (const url of endpoints) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
      try {
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) continue
        const data = (await res.json()) as { rates?: Record<string, number> }
        const value = data?.rates?.[currency]
        if (typeof value === "number" && Number.isFinite(value) && value > 0) return value
      } catch {
      } finally {
        clearTimeout(timer)
      }
    }
    return null
  }

  const getRate = async (): Promise<number | null> => {
    await syncCurrency()
    if (!VALID_CODE.test(currency)) return null
    const now = Date.now()
    if (rate !== null && rateCurrency === currency && now - fetchedAt < refreshMs) return rate
    if (inflight) return inflight
    if (now - lastAttempt < RETRY_MS && rateCurrency === currency) return rate
    lastAttempt = now
    const target = currency
    inflight = fetchRate()
      .then((value) => {
        if (value !== null) {
          rate = value
          rateCurrency = target
          fetchedAt = Date.now()
        }
        return value
      })
      .finally(() => {
        inflight = null
      })
    return inflight
  }

  void getRate()

  const formatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

  const parseAmount = (text: string): number | null => {
    const value = Number(text.replace(/,/g, ""))
    return Number.isFinite(value) ? value : null
  }

  const BEFORE_RE = /(\$|\bUSD)\s*(\d[\d,]*(?:\.\d+)?)(?![\d,.])(?!\s*\()/gi
  const AFTER_RE = /(\d[\d,]*(?:\.\d+)?)\s*(?:USD\b|\$)(?!\s*\()/gi

  const convert = (text: string, r: number): string => {
    let result = text.replace(BEFORE_RE, (full, _sym, amount) => {
      const value = parseAmount(amount)
      if (value === null) return full
      return `${full} (${formatter.format(value * r)} ${symbolLabel()})`
    })
    result = result.replace(AFTER_RE, (full, amount) => {
      const value = parseAmount(amount)
      if (value === null) return full
      return `${full} (${formatter.format(value * r)} ${symbolLabel()})`
    })
    return result
  }

  return {
    "experimental.text.complete": async (
      _input: { sessionID: string; messageID: string; partID: string },
      output: { text: string },
    ) => {
      if (!output.text) return
      const r = await getRate()
      if (r === null) return
      output.text = convert(output.text, r)
    },
  }
}

export default { id: "currency", server }
