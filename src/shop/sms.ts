// Reads Easypaisa / JazzCash SMS into draft shop entries. Nothing is saved here:
// the Easypaisa & JazzCash page shows each draft and the user confirms it.
// Patterns come from real JazzCash messages (sender 8558, Dec 2026). Easypaisa
// samples are still to come, so Easypaisa messages show as "not recognised".
import type { TxnKind, WalletType } from './data'

export type SmsKind = 'sent' | 'raast_in' | 'till_in' | 'mdr_cashback' | 'load' | 'bundle'

export interface SmsDraft {
  provider: Extract<WalletType, 'jazzcash' | 'easypaisa'>
  type: SmsKind
  amount: number
  /** Fee or MDR the provider took from the shop (not the fee the shop charged the customer). */
  providerFee: number
  tid: string
  /** Name, account or mobile number on the other side, as written in the SMS. */
  party: string | null
  /** What the shop most likely did. The user can change it before saving. */
  kind: TxnKind
}

const num = (s?: string) => (s ? Number(s.replace(/,/g, '')) : 0)
const AMT = String.raw`Rs\.?\s*([\d,]+(?:\.\d+)?)`
const clean = (s?: string) => (s ? s.replace(/\s+/g, ' ').trim().replace(/[ ,.]+$/, '') : null)

const JAZZ: { type: SmsKind; re: RegExp; kind: TxnKind; party?: number; fee?: number; tid: number }[] = [
  // "Rs 770.00 sent to ALI RAZA, A/C: *******1234 on 16/12/2026 at 13:07:32. Fee: Rs 0.00, TID:300000000001 via JazzCash"
  { type: 'sent', kind: 'send', re: new RegExp(String.raw`^${AMT}\s+sent to\s+(.+?),?\s*A\/?\s*C\s*:\s*([*\d]+).*?Fee:\s*${AMT}.*?TID\s*:?\s*(\d+)`, 'is'), party: 2, fee: 4, tid: 5 },
  // "Rs 5,000.00 received in your JazzCash Mobile Account:03000000000 via Raast. TID: 300000000002"
  { type: 'raast_in', kind: 'receive', re: new RegExp(String.raw`^${AMT}\s+received\s+in\s+your JazzCash.*?via\s+Raast.*?TID\s*:?\s*(\d+)`, 'is'), tid: 2 },
  // "Rs 2,500.00 received via Till ID : 900000000,Fee: Rs 6.25 , from ALI RAZA , JazzCash A/C :0300****123 on ... TID: 300000000003"
  { type: 'till_in', kind: 'receive', re: new RegExp(String.raw`^${AMT}\s+received via Till ID\s*:?\s*\d+\s*,?\s*Fee:\s*${AMT}\s*,?\s*from\s+(.+?)\s*,\s*JazzCash.*?TID\s*:?\s*(\d+)`, 'is'), fee: 2, party: 3, tid: 4 },
  // "Dear Merchant, you have received MDR Cashback of Rs 6.25 in your JazzCash Business account. Cashback TID: 300000000004"
  { type: 'mdr_cashback', kind: 'commission_payout', re: new RegExp(String.raw`MDR Cashback of\s+${AMT}.*?TID\s*:?\s*(\d+)`, 'is'), tid: 2 },
  // "Mobile Load for Prepaid number To 03000000000 of Rs 200.00 has been purchased on 17-12-2026 Fee: Rs 0.00 , TID: 300000000005."
  { type: 'load', kind: 'load', re: new RegExp(String.raw`Mobile Load for .*?number\s+(?:To\s+)?(\d+)\s+of\s+${AMT}.*?Fee:\s*${AMT}.*?TID\s*:?\s*(\d+)`, 'is'), party: 1, fee: 3, tid: 4 },
  // "Mobile Bundle Super Ghanta for Prepaid number 923000000000 of Rs 20.00 has been purchased on 16-12-2026 Fee: Rs 0.00 , TID: 300000000006."
  { type: 'bundle', kind: 'load', re: new RegExp(String.raw`Mobile Bundle\s+(.*?)\s+for .*?number\s+(\d+)\s+of\s+${AMT}.*?Fee:\s*${AMT}.*?TID\s*:?\s*(\d+)`, 'is'), party: 2, fee: 4, tid: 5 },
]
// Where the amount sits in each pattern (it is not always the first group).
const AMOUNT_GROUP: Record<SmsKind, number> = { sent: 1, raast_in: 1, till_in: 1, mdr_cashback: 1, load: 2, bundle: 3 }

/** Senders to read on the phone. 8558 = JazzCash. 3737 = Easypaisa (not parsed yet). */
export const SMS_SENDERS = ['8558', '3737', 'JazzCash', 'easypaisa']

export function parseSms(body: string): SmsDraft | null {
  const text = body.replace(/\u00a0/g, ' ').trim()
  for (const p of JAZZ) {
    const m = text.match(p.re)
    if (!m) continue
    let party = p.party ? clean(m[p.party]) : null
    if (p.type === 'sent' && m[3]) party = `${party} (A/C ${m[3]})`
    if (p.type === 'bundle') party = `${clean(m[1])} · ${m[2]}`
    return {
      provider: 'jazzcash', type: p.type, amount: num(m[AMOUNT_GROUP[p.type]]), providerFee: p.fee ? num(m[p.fee]) : 0,
      tid: m[p.tid], party, kind: p.kind,
    }
  }
  return null
}

export const SMS_LABEL: Record<SmsKind, string> = {
  sent: 'Money sent', raast_in: 'Received (Raast)', till_in: 'Received (Till / QR)', mdr_cashback: 'MDR cashback', load: 'Mobile load', bundle: 'Mobile bundle',
}

/**
 * What the shop can say happened, per SMS type. The first choice is the default.
 * "other" means it was not agent work: the wallet changes but nothing counts as income.
 */
export const SMS_CHOICES: Record<SmsKind, { kind: TxnKind | 'other'; label: string }[]> = {
  sent: [{ kind: 'send', label: 'Customer paid cash, I sent it' }, { kind: 'cash_in', label: 'Cash in (deposit) for customer' }, { kind: 'bill', label: 'Bill payment' }, { kind: 'other', label: 'Not agent work (my own payment)' }],
  raast_in: [{ kind: 'receive', label: 'Customer collected cash' }, { kind: 'cash_out', label: 'Cash out (withdraw)' }, { kind: 'other', label: 'Not agent work (money for me)' }],
  till_in: [{ kind: 'receive', label: 'Customer collected cash' }, { kind: 'cash_out', label: 'Cash out (withdraw)' }, { kind: 'other', label: 'Payment for something I sold' }],
  mdr_cashback: [{ kind: 'commission_payout', label: 'MDR refund (fee given back)' }],
  load: [{ kind: 'load', label: 'Customer paid cash for load' }, { kind: 'other', label: 'My own load' }],
  bundle: [{ kind: 'load', label: 'Customer paid cash for bundle' }, { kind: 'other', label: 'My own bundle' }],
}
