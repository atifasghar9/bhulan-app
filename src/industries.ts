import type { Company } from './lib/types'

export const isSchool = (c?: Company | null) => !!c?.industry && /school|education/i.test(c.industry)
export const isPoultry = (c?: Company | null) => !!c?.industry && /poultry|farm/i.test(c.industry)
/** Mobile money agent + digital services shop (Easypaisa/JazzCash, photocopy, accessories). */
export const isShop = (c?: Company | null) => !!c?.industry && /easypaisa|jazzcash|mobile money|money agent|digital/i.test(c.industry)
