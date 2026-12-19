import { api } from '../lib/api'
import type { Company } from '../lib/types'
import { retail } from './retail'
import { construction } from './construction'
import { manufacturing } from './manufacturing'
import { hospitality } from './hospitality'
import { manpower } from './manpower'
import { travel } from './travel'
import type { Vertical } from './types'

export const VERTICALS: Vertical[] = [travel, retail, construction, manufacturing, hospitality, manpower]

/** Industry demos that are not yet connected to the live database show only in demo mode. */
export function verticalOf(c?: Company | null): Vertical | null {
  if (!c?.industry) return null
  const v = VERTICALS.find((x) => x.match.test(c.industry!)) ?? null
  return v && (v.live || api.mode === 'demo') ? v : null
}
