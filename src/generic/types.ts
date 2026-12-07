import type { ReactNode } from 'react'

export type Tone = 'grey' | 'green' | 'red' | 'amber' | 'navy'
export type Rec = Record<string, unknown> & { id: string }

export interface Opt { value: string; label: string; tone?: Tone }

export interface FieldDef {
  key: string
  label: string
  type?: 'text' | 'textarea' | 'number' | 'money' | 'date' | 'select' | 'ref' | 'phone' | 'bool'
  options?: Opt[]
  ref?: string               // entity key, for type "ref"
  required?: boolean
  list?: boolean             // show as a column in the list
  filter?: boolean           // offer as a filter (select / ref)
  hint?: string
  default?: unknown | (() => unknown)
  wide?: boolean             // full width in the form
}

export interface Kpi { label: string; value: ReactNode; foot?: ReactNode; tone?: 'red' | 'amber'; to?: string }

/** Everything loaded for a list or detail page: each entity's rows by key. */
export type Ctx = Record<string, Rec[]>

export interface EntityDef {
  key: string                // route key and default table
  table?: string
  title: string              // plural, e.g. "Products"
  one: string                // singular, e.g. "product"
  label: string              // field shown as the record's name
  sub?: (r: Rec, c: Ctx) => ReactNode
  fields: FieldDef[]
  order?: string
  desc?: boolean
  needs?: string[]           // other entities to load for lookups and KPIs
  kpis?: (rows: Rec[], c: Ctx) => Kpi[]
  cols?: { label: string; num?: boolean; render: (r: Rec, c: Ctx) => ReactNode }[]
  children?: { entity: string; fk: string; title?: string }[]
  intro?: string
  actions?: { label: string; to: string }[]
  /** Runs after a new record is saved, e.g. to add a purchase to stock. */
  afterInsert?: (row: Rec, cid: string) => Promise<void>
}
