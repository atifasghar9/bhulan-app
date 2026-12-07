import type { Company } from './lib/types'

export const isSchool = (c?: Company | null) => !!c?.industry && /school|education/i.test(c.industry)
export const isPoultry = (c?: Company | null) => !!c?.industry && /poultry|farm/i.test(c.industry)
