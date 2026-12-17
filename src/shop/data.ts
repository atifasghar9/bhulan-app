import { api } from '../lib/api'

export const t = api.t

export type WalletType = 'easypaisa' | 'jazzcash' | 'cash' | 'bank' | 'other'
export interface Wallet {
  id: string; name: string; type: WalletType; opening_balance: number; low_alert: number
  target_float?: number | null; active: boolean; sort_order: number
}
export type TxnKind = 'cash_in' | 'cash_out' | 'send' | 'receive' | 'load' | 'bill' | 'commission_payout' | 'transfer' | 'adjust'
export interface Txn {
  id: string; date: string; kind: TxnKind; wallet_id: string; wallet_delta: number
  other_wallet_id?: string | null; other_delta: number; amount: number; fee: number; commission: number
  tid?: string | null; customer?: string | null; note?: string | null; source: 'manual' | 'sms'; created_at?: string; receipt_id?: string | null
}
export interface ShopSale { id: string; date: string; category: string; item?: string | null; qty: number; amount: number; cost: number; wallet_id: string; note?: string | null; created_at?: string; receipt_id?: string | null }
export interface ShopExpense { id: string; date: string; category: string; description?: string | null; amount: number; method: string; scope?: 'shop' | 'home' | null; wallet_id?: string | null; created_at?: string; receipt_id?: string | null }
export interface DayClose { id: string; wallet_id: string; date: string; expected: number; counted: number; note?: string | null }

export interface Party { id: string; name: string; phone?: string | null; note?: string | null; active: boolean; created_at?: string }
export interface Loan { id: string; party_id: string; date: string; direction: 'gave' | 'got'; amount: number; wallet_id?: string | null; due_date?: string | null; note?: string | null; receipt_id?: string | null; created_at?: string }

export interface ShopData { wallets: Wallet[]; txns: Txn[]; sales: ShopSale[]; expenses: ShopExpense[]; closes: DayClose[]; parties: Party[]; loans: Loan[] }

export async function loadShop(cid: string): Promise<ShopData> {
  // Loans need migration 0013; until it is run the rest of the shop still works.
  const soft = <T,>(p: Promise<T[]>) => p.catch(() => [] as T[])
  const [wallets, txns, sales, expenses, closes, parties, loans] = await Promise.all([
    t.list<Wallet>('shop_wallets', cid, { order: 'sort_order' }),
    t.list<Txn>('shop_txns', cid, { order: 'date', desc: true }),
    t.list<ShopSale>('shop_sales', cid, { order: 'date', desc: true }),
    t.list<ShopExpense>('expenses', cid, { order: 'date', desc: true }),
    t.list<DayClose>('shop_day_close', cid, { order: 'date', desc: true }),
    soft(t.list<Party>('shop_parties', cid, { order: 'name' })),
    soft(t.list<Loan>('shop_loans', cid, { order: 'date', desc: true })),
  ])
  // Newest first, and within a day the latest entry first.
  const byTime = <T extends { date: string; created_at?: string }>(a: T, b: T) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')
  return { wallets, txns: txns.sort(byTime), sales: sales.sort(byTime), expenses: expenses.sort(byTime), closes, parties, loans: loans.sort(byTime) }
}

export const WALLET_TYPES: { value: WalletType; label: string }[] = [
  { value: 'easypaisa', label: 'Easypaisa' }, { value: 'jazzcash', label: 'JazzCash' },
  { value: 'cash', label: 'Cash drawer' }, { value: 'bank', label: 'Bank account' }, { value: 'other', label: 'Other' },
]
export const isEWallet = (w?: Wallet) => !!w && (w.type === 'easypaisa' || w.type === 'jazzcash' || w.type === 'other')

/**
 * Agent transaction kinds, from the shop's side.
 * "in": the customer hands over cash and e-money leaves the shop's wallet.
 * "out": e-money comes into the shop's wallet and the shop pays out cash.
 */
export const AGENT_KINDS: { value: TxnKind; label: string; hint: string; dir: 'in' | 'out' | 'none' }[] = [
  { value: 'cash_in', label: 'Cash in (deposit)', hint: 'Customer gives cash, you deposit it into their account', dir: 'in' },
  { value: 'cash_out', label: 'Cash out (withdraw)', hint: 'Customer withdraws, you pay them cash', dir: 'out' },
  { value: 'send', label: 'Send money', hint: 'Customer gives cash to send to someone (CNIC or mobile)', dir: 'in' },
  { value: 'receive', label: 'Receive money', hint: 'Customer collects money sent to them, you pay cash', dir: 'out' },
  { value: 'load', label: 'Mobile load', hint: 'Customer pays cash for a mobile load / package', dir: 'in' },
  { value: 'bill', label: 'Bill payment', hint: 'Customer pays cash for an electricity, gas or other bill', dir: 'in' },
  { value: 'commission_payout', label: 'Commission credited', hint: 'Easypaisa/JazzCash paid your commission into the wallet. Not counted as income again.', dir: 'none' },
]
export const KIND_LABEL: Record<TxnKind, string> = {
  ...Object.fromEntries(AGENT_KINDS.map((k) => [k.value, k.label])) as Record<TxnKind, string>,
  transfer: 'Transfer', adjust: 'Correction',
}

/** Signed effect of an agent transaction on the e-wallet and on the cash drawer. */
export function agentDeltas(kind: TxnKind, amount: number, fee: number) {
  const dir = AGENT_KINDS.find((k) => k.value === kind)?.dir ?? 'none'
  if (dir === 'in') return { wallet: -amount, cash: amount + fee }
  if (dir === 'out') return { wallet: amount, cash: -amount + fee }
  return { wallet: amount, cash: 0 }
}

export const SALE_CATS = ['Photocopy', 'Printing', 'Accessories', 'Electronics', 'Other']
export const EXPENSE_CATS = {
  shop: ['Rent', 'Electricity', 'Internet', 'Paper & toner', 'Repairs', 'Salary', 'Other'],
  home: ['Electricity', 'Grocery', 'Internet', 'Gas', 'Petrol', 'Maintenance', 'School fees', 'Other'],
}

/** Every money movement for one wallet, up to and including a date if given. */
export function movements(d: ShopData, walletId: string, upto?: string) {
  const ok = (date: string) => !upto || date <= upto
  const out: { date: string; created_at?: string; label: string; detail: string; delta: number; ref: { table: string; id: string } }[] = []
  for (const x of d.txns) {
    if (!ok(x.date)) continue
    const label = KIND_LABEL[x.kind] + (x.source === 'sms' ? ' (SMS)' : '')
    const detail = [x.customer, x.tid ? `TID ${x.tid}` : '', x.note].filter(Boolean).join(' · ')
    if (x.wallet_id === walletId) out.push({ date: x.date, created_at: x.created_at, label, detail, delta: Number(x.wallet_delta), ref: { table: 'shop_txns', id: x.id } })
    if (x.other_wallet_id === walletId && Number(x.other_delta)) out.push({ date: x.date, created_at: x.created_at, label, detail, delta: Number(x.other_delta), ref: { table: 'shop_txns', id: x.id } })
  }
  for (const s of d.sales) if (s.wallet_id === walletId && ok(s.date)) out.push({ date: s.date, created_at: s.created_at, label: `Sale: ${s.category}`, detail: s.item ?? '', delta: Number(s.amount), ref: { table: 'shop_sales', id: s.id } })
  for (const e of d.expenses) if (e.wallet_id === walletId && ok(e.date)) out.push({ date: e.date, created_at: e.created_at, label: `${e.scope === 'home' ? 'Home' : 'Shop'} expense: ${e.category}`, detail: e.description ?? '', delta: -Number(e.amount), ref: { table: 'expenses', id: e.id } })
  for (const l of d.loans) if (l.wallet_id === walletId && ok(l.date)) {
    const who = d.parties.find((p) => p.id === l.party_id)?.name ?? ''
    out.push({ date: l.date, created_at: l.created_at, label: l.direction === 'gave' ? `Loan given: ${who}` : `Loan received: ${who}`, detail: l.note ?? '', delta: l.direction === 'gave' ? -Number(l.amount) : Number(l.amount), ref: { table: 'shop_loans', id: l.id } })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))
}

export function balance(d: ShopData, w: Wallet, upto?: string) {
  return Number(w.opening_balance) + movements(d, w.id, upto).reduce((s, m) => s + m.delta, 0)
}

export const cashWallet = (d: ShopData) => d.wallets.find((w) => w.type === 'cash' && w.active)

/** Income, expenses and savings between two dates (inclusive). */
export function totals(d: ShopData, from: string, to: string) {
  const inR = (x: { date: string }) => x.date >= from && x.date <= to
  const txns = d.txns.filter(inR), sales = d.sales.filter(inR), exp = d.expenses.filter(inR)
  const fees = txns.reduce((s, x) => s + Number(x.fee), 0)
  const commission = txns.reduce((s, x) => s + Number(x.commission), 0)
  const salesAmount = sales.reduce((s, x) => s + Number(x.amount), 0)
  const salesProfit = sales.reduce((s, x) => s + Number(x.amount) - Number(x.cost), 0)
  const photocopyProfit = sales.filter((x) => /photo|print/i.test(x.category)).reduce((s, x) => s + Number(x.amount) - Number(x.cost), 0)
  const shopExp = exp.filter((e) => e.scope !== 'home').reduce((s, x) => s + Number(x.amount), 0)
  const homeExp = exp.filter((e) => e.scope === 'home').reduce((s, x) => s + Number(x.amount), 0)
  const income = fees + commission + salesProfit
  const agentCount = txns.filter((x) => AGENT_KINDS.some((k) => k.value === x.kind && k.dir !== 'none')).length
  return { fees, commission, salesAmount, salesProfit, photocopyProfit, shopExp, homeExp, income, spent: shopExp + homeExp, saved: income - shopExp - homeExp, agentCount }
}

export const n0 = (n: number) => Math.round(n).toLocaleString('en-PK')
export const signed = (n: number) => (n > 0 ? '+ ' : n < 0 ? '- ' : '') + 'Rs ' + n0(Math.abs(n))

export const pad2 = (n: number) => String(n).padStart(2, '0')
export const localIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export const todayIso = () => localIso(new Date())
export function addDays(iso: string, n: number) { const [y, m, dd] = iso.split('-').map(Number); return localIso(new Date(y, m - 1, dd + n)) }
export const monthStart = (iso: string) => iso.slice(0, 8) + '01'
export function monthEnd(iso: string) { const [y, m] = iso.split('-').map(Number); return localIso(new Date(y, m, 0)) }
export function addMonths(iso: string, n: number) { const [y, m] = iso.split('-').map(Number); return localIso(new Date(y, m - 1 + n, 1)) }
export const monthLabel = (iso: string) => new Date(iso.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

/** First-time setup: the four usual wallets. */
export const DEFAULT_WALLETS: Omit<Wallet, 'id'>[] = [
  { name: 'Cash drawer', type: 'cash', opening_balance: 0, low_alert: 5000, target_float: 40000, active: true, sort_order: 1 },
  { name: 'Easypaisa', type: 'easypaisa', opening_balance: 0, low_alert: 10000, target_float: 60000, active: true, sort_order: 2 },
  { name: 'JazzCash', type: 'jazzcash', opening_balance: 0, low_alert: 10000, target_float: 30000, active: true, sort_order: 3 },
  { name: 'Bank', type: 'bank', opening_balance: 0, low_alert: 0, target_float: null, active: true, sort_order: 4 },
]

/** A person's loan balance: above 0 they owe the shop (lena), below 0 the shop owes them (dena). */
export function partyBalance(d: ShopData, partyId: string, before?: string) {
  return d.loans.filter((l) => l.party_id === partyId && (!before || l.date < before))
    .reduce((s, l) => s + (l.direction === 'gave' ? 1 : -1) * Number(l.amount), 0)
}

export type Period = 'day' | 'week' | 'month'
/** Start and end (inclusive) of the day, week (Monday to Sunday) or month that holds a date. */
export function periodRange(p: Period, iso: string): [string, string] {
  if (p === 'day') return [iso, iso]
  if (p === 'month') return [monthStart(iso), monthEnd(iso)]
  const [y, m, dd] = iso.split('-').map(Number)
  const dow = (new Date(y, m - 1, dd).getDay() + 6) % 7
  const from = addDays(iso, -dow)
  return [from, addDays(from, 6)]
}
export function shiftPeriod(p: Period, iso: string, n: number) {
  return p === 'day' ? addDays(iso, n) : p === 'week' ? addDays(iso, 7 * n) : addMonths(iso, n)
}
export function periodLabel(p: Period, iso: string) {
  const [a, b] = periodRange(p, iso)
  const f = (x: string, o: Intl.DateTimeFormatOptions) => new Date(x + 'T00:00:00').toLocaleDateString('en-GB', o)
  if (p === 'day') return f(a, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  if (p === 'month') return monthLabel(a)
  return `${f(a, { day: 'numeric', month: 'short' })} – ${f(b, { day: 'numeric', month: 'short', year: 'numeric' })}`
}
