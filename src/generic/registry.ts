import type { EntityDef, Rec, Ctx } from './types'

const REG: Record<string, EntityDef> = {}
export function register(...defs: EntityDef[]) { for (const d of defs) REG[d.key] = d }
export const entity = (key: string) => REG[key]
export const tableOf = (d: EntityDef) => d.table ?? d.key

export function refLabel(c: Ctx, key: string, id: unknown): string {
  if (!id) return '-'
  const d = REG[key]
  const r = (c[key] ?? []).find((x) => x.id === id)
  return r ? String(r[d?.label ?? 'name'] ?? '-') : '-'
}

export const num = (v: unknown) => Number(v ?? 0) || 0
export const sum = (rows: Rec[], k: string) => rows.reduce((s, r) => s + num(r[k]), 0)
