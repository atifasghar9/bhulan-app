import { api } from '../lib/api'
import type { Company } from '../lib/types'
import { retail } from './retail'
import { construction } from './construction'
import { manufacturing } from './manufacturing'
import { hospitality } from './hospitality'
import { manpower } from './manpower'
import type { Vertical } from './types'

export const VERTICALS: Vertical[] = [retail, construction, manufacturing, hospitality, manpower]

/** Industry demos that are not yet connected to the live database show only in demo mode. */
export function verticalOf(c?: Company | null): Vertical | null {
  if (api.mode !== 'demo' || !c?.industry) return null
  return VERTICALS.find((v) => v.match.test(c.industry!)) ?? null
}
