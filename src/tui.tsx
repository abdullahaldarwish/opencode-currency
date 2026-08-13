/** @jsxImportSource @opentui/solid */
import { createSignal } from "solid-js"
import path from "node:path"
import { promises as fs } from "node:fs"

type Currency = { code: string; name: string }

const CURRENCIES: Currency[] = [
  { code: "USD", name: "US Dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "JPY", name: "Japanese Yen" },
  { code: "CHF", name: "Swiss Franc" },
  { code: "CAD", name: "Canadian Dollar" },
  { code: "AUD", name: "Australian Dollar" },
  { code: "NZD", name: "New Zealand Dollar" },
  { code: "CNY", name: "Chinese Yuan" },
  { code: "HKD", name: "Hong Kong Dollar" },
  { code: "SGD", name: "Singapore Dollar" },
  { code: "KRW", name: "South Korean Won" },
  { code: "INR", name: "Indian Rupee" },
  { code: "BRL", name: "Brazilian Real" },
  { code: "MXN", name: "Mexican Peso" },
  { code: "ZAR", name: "South African Rand" },
  { code: "RUB", name: "Russian Ruble" },
  { code: "TRY", name: "Turkish Lira" },
  { code: "SEK", name: "Swedish Krona" },
  { code: "NOK", name: "Norwegian Krone" },
  { code: "DKK", name: "Danish Krone" },
  { code: "PLN", name: "Polish Zloty" },
  { code: "CZK", name: "Czech Koruna" },
  { code: "HUF", name: "Hungarian Forint" },
  { code: "RON", name: "Romanian Leu" },
  { code: "BGN", name: "Bulgarian Lev" },
  { code: "ISK", name: "Icelandic Krona" },
  { code: "ILS", name: "Israeli New Shekel" },
  { code: "SAR", name: "Saudi Riyal" },
  { code: "AED", name: "UAE Dirham" },
  { code: "KWD", name: "Kuwaiti Dinar" },
  { code: "QAR", name: "Qatari Riyal" },
  { code: "BHD", name: "Bahraini Dinar" },
  { code: "OMR", name: "Omani Rial" },
  { code: "JOD", name: "Jordanian Dinar" },
  { code: "EGP", name: "Egyptian Pound" },
  { code: "LBP", name: "Lebanese Pound" },
  { code: "IQD", name: "Iraqi Dinar" },
  { code: "SYP", name: "Syrian Pound" },
  { code: "YER", name: "Yemeni Rial" },
  { code: "LYD", name: "Libyan Dinar" },
  { code: "TND", name: "Tunisian Dinar" },
  { code: "DZD", name: "Algerian Dinar" },
  { code: "MAD", name: "Moroccan Dirham" },
  { code: "SDG", name: "Sudanese Pound" },
  { code: "SOS", name: "Somali Shilling" },
  { code: "DJF", name: "Djiboutian Franc" },
  { code: "MRU", name: "Mauritanian Ouguiya" },
  { code: "PKR", name: "Pakistani Rupee" },
  { code: "AFN", name: "Afghan Afghani" },
  { code: "BDT", name: "Bangladeshi Taka" },
  { code: "LKR", name: "Sri Lankan Rupee" },
  { code: "IDR", name: "Indonesian Rupiah" },
  { code: "MYR", name: "Malaysian Ringgit" },
  { code: "THB", name: "Thai Baht" },
  { code: "VND", name: "Vietnamese Dong" },
  { code: "PHP", name: "Philippine Peso" },
  { code: "NGN", name: "Nigerian Naira" },
  { code: "GHS", name: "Ghanaian Cedi" },
  { code: "KES", name: "Kenyan Shilling" },
  { code: "ETB", name: "Ethiopian Birr" },
  { code: "UAH", name: "Ukrainian Hryvnia" },
  { code: "KZT", name: "Kazakhstani Tenge" },
  { code: "ARS", name: "Argentine Peso" },
  { code: "CLP", name: "Chilean Peso" },
  { code: "COP", name: "Colombian Peso" },
  { code: "PEN", name: "Peruvian Sol" },
]

const VALID_CODE = /^[A-Z]{3}$/
const DEFAULT_ENDPOINTS = (base: string) => [
  `https://open.er-api.com/v6/latest/${base}`,
  `https://api.exchangerate-api.com/v4/latest/${base}`,
  `https://api.frankfurter.dev/v1/latest?base=${base}`,
]

const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })

const tui = async (api: any, _options: any) => {
  const directory = () => api.state.path.directory || process.cwd()
  const settingsPath = () => path.join(directory(), ".opencode", "currency.json")

  const readCurrency = async (): Promise<string> => {
    try {
      const raw = await fs.readFile(settingsPath(), "utf8")
      const data = JSON.parse(raw) as { currency?: string }
      const code = typeof data?.currency === "string" ? data.currency.trim().toUpperCase() : ""
      if (VALID_CODE.test(code)) return code
    } catch {}
    return ""
  }

  const writeCurrency = async (code: string) => {
    await fs.mkdir(path.dirname(settingsPath()), { recursive: true })
    await fs.writeFile(settingsPath(), JSON.stringify({ currency: code }, null, 2) + "\n", "utf8")
  }

  const fetchRate = async (code: string): Promise<number | null> => {
    for (const url of DEFAULT_ENDPOINTS("USD")) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 8000)
      try {
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) continue
        const data = (await res.json()) as { rates?: Record<string, number> }
        const value = data?.rates?.[code]
        if (typeof value === "number" && Number.isFinite(value) && value > 0) return value
      } catch {
      } finally {
        clearTimeout(timer)
      }
    }
    return null
  }

  const [currency, setCurrency] = createSignal("")
  const [rate, setRate] = createSignal<number | null>(null)

  const refreshRate = async (code: string) => {
    if (!VALID_CODE.test(code)) return
    const value = await fetchRate(code)
    setRate(value)
  }

  const descriptor = Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, "format")
  if (descriptor?.get) {
    const originalGet = descriptor.get
    Object.defineProperty(Intl.NumberFormat.prototype, "format", {
      get() {
        const self = this
        const original = originalGet.call(self)
        return function (value: unknown) {
          const result = original(value)
          try {
            const options = self.resolvedOptions()
            const r = rate()
            const code = currency()
            if (
              options.style === "currency" &&
              options.currency === "USD" &&
              r !== null &&
              typeof value === "number" &&
              Number.isFinite(value) &&
              value > 0
            ) {
              return `${result} (${fmt.format(value * r)} ${code})`
            }
          } catch {}
          return result
        }
      },
      set: descriptor.set,
      enumerable: descriptor.enumerable,
      configurable: descriptor.configurable,
    })

    api.lifecycle.onDispose(() => {
      Object.defineProperty(Intl.NumberFormat.prototype, "format", descriptor)
    })
  }

  void readCurrency().then((code) => {
    setCurrency(code)
    void refreshRate(code)
  })

  const { DialogSelect, toast, dialog } = api.ui

  api.keymap.registerLayer({
    commands: [
      {
        name: "currency.set",
        title: "set currency",
        namespace: "palette",
        run() {
          dialog.setSize("medium")
          dialog.replace(() => (
            <DialogSelect
              title="set currency"
              placeholder="Search currency..."
              options={CURRENCIES.map((c) => ({ title: c.code, value: c.code, description: c.name }))}
              current={currency()}
              onSelect={async (option: { value: unknown }) => {
                const code = typeof option.value === "string" ? option.value : ""
                if (!VALID_CODE.test(code)) return
                await writeCurrency(code)
                setCurrency(code)
                dialog.clear()
                void refreshRate(code)
                toast({ variant: "success", title: "Currency", message: `Prices will show in ${code}` })
              }}
            />
          ))
        },
      },
    ],
    bindings: [],
  })
}

export default { id: "currency-tui", tui }