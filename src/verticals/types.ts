import type { ComponentType } from 'react'
import type { IconName } from '../components/icons'

export interface VNav { to: string; label: string; short: string; icon: IconName; main?: boolean }
export interface Vertical {
  id: string
  name: string
  match: RegExp                       // matches company.industry
  /** Connected to the live database (has its own migration), not demo-only. */
  live?: boolean
  nav: VNav[]
  Dashboard: ComponentType
  routes: { path: string; element: ComponentType }[]
  expenseCats?: string[]
}
