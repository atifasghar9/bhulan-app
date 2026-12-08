import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rows, salaries, staff, type P } from './kit'

export function seedManufacturing() {
  const cid = 'demo-manufacturing'
  const company: Company = { id: cid, name: 'Crescent Plastic Industries', industry: 'Manufacturing', city: 'Gujranwala', phone: '+92 55 384 0000', address: 'Plot 22, Industrial Estate, G.T. Road, Gujranwala', currency: 'PKR' }
  const people: P[] = [
    ['Tariq Mehmood', 'Mehmood Ahmed', 'Production', 'Production Manager', 220000], ['Shahid Iqbal', 'Iqbal Hussain', 'Production', 'Shift Supervisor', 95000],
    ['Asif Ali', 'Ali Muhammad', 'Production', 'Machine Operator', 48000], ['Nadeem Abbas', 'Ghulam Abbas', 'Production', 'Machine Operator', 48000],
    ['Imran Khalid', 'Khalid Pervez', 'Production', 'Machine Operator', 46000], ['Yasir Hussain', 'Altaf Hussain', 'Maintenance', 'Mould Technician', 70000],
    ['Rizwan Akhtar', 'Akhtar Ali', 'Store', 'Store Keeper', 55000], ['Hina Batool', 'Syed Batool Shah', 'Accounts', 'Accountant', 105000, 'permanent', 'female'],
    ['Sohail Anjum', 'Anjum Pervez', 'Sales', 'Sales Officer', 85000], ['Bilal Ahmed', 'Mushtaq Ahmed', 'Packing', 'Packer', 40000, 'contract'],
  ]
  const employees = staff(cid, 'CPI', 'Gujranwala', people, 71)
  reseed(81)
  const { id, C } = rows(cid, 'mfg')
  const m = (key: string, name: string, unit: string, stock: number, cost: number, reorder: number) => C({ id: `mat-${key}`, name, unit, stock, cost, reorder })
  const materials = [
    m('pp', 'PP granules (virgin)', 'kg', 4200, 395, 1500), m('rpp', 'PP granules (recycled)', 'kg', 2600, 210, 1000), m('hd', 'HDPE granules', 'kg', 900, 420, 1000),
    m('mbb', 'Masterbatch blue', 'kg', 180, 950, 50), m('mbr', 'Masterbatch red', 'kg', 35, 980, 50), m('ctn', 'Carton (master)', 'pcs', 1400, 85, 400),
    m('lbl', 'Labels', 'pcs', 9000, 3, 2000), m('hdl', 'Steel handle', 'pcs', 2200, 18, 800),
  ]
  const products = [
    C({ id: 'prd-bkt', name: 'Bucket 20 L', sku: 'BK-20', price: 420, stock: 860 }),
    C({ id: 'prd-chr', name: 'Plastic chair (armless)', sku: 'CH-01', price: 1650, stock: 240 }),
    C({ id: 'prd-tub', name: 'Washing tub 40 L', sku: 'TB-40', price: 780, stock: 310 }),
    C({ id: 'prd-jug', name: 'Water jug 2.5 L', sku: 'JG-25', price: 260, stock: 1500 }),
    C({ id: 'prd-crt', name: 'Fruit crate', sku: 'CR-10', price: 690, stock: 95 }),
  ]
  const recipe: [string, string, number][] = [
    ['prd-bkt', 'mat-pp', 0.55], ['prd-bkt', 'mat-mbb', 0.01], ['prd-bkt', 'mat-hdl', 1], ['prd-bkt', 'mat-lbl', 1], ['prd-bkt', 'mat-ctn', 0.05],
    ['prd-chr', 'mat-pp', 2.1], ['prd-chr', 'mat-rpp', 0.6], ['prd-chr', 'mat-mbr', 0.03], ['prd-chr', 'mat-lbl', 1],
    ['prd-tub', 'mat-rpp', 1.1], ['prd-tub', 'mat-mbb', 0.015], ['prd-tub', 'mat-lbl', 1], ['prd-tub', 'mat-ctn', 0.1],
    ['prd-jug', 'mat-pp', 0.32], ['prd-jug', 'mat-mbb', 0.006], ['prd-jug', 'mat-lbl', 1], ['prd-jug', 'mat-ctn', 0.04],
    ['prd-crt', 'mat-hd', 1.2], ['prd-crt', 'mat-mbr', 0.02],
  ]
  const bom = recipe.map(([product_id, material_id, qty]) => C({ id: id(), line: 'Material', product_id, material_id, qty }))
  const cost = (p: string, q: number) => Math.round(recipe.filter((r) => r[0] === p).reduce((s, r) => s + r[2] * Number(materials.find((x) => x.id === r[1])!.cost), 0) * q * 1.03)
  const orders: Row[] = []
  let n = 1201
  for (let k = 20; k >= 1; k--) {
    const p = pick(products), qty = p.id === 'prd-chr' ? int(2, 6) * 50 : int(4, 12) * 100
    orders.push(C({ id: id(), order_no: `PO-${n++}`, product_id: p.id, qty, date: dayOf(-k * 2), wastage_pct: 3, status: 'done', done_on: dayOf(-k * 2 + 1), cost: cost(String(p.id), qty) }))
  }
  orders.push(C({ id: id(), order_no: `PO-${n++}`, product_id: 'prd-chr', qty: 200, date: dayOf(0), wastage_pct: 3, status: 'running', cost: null }))
  orders.push(C({ id: id(), order_no: `PO-${n++}`, product_id: 'prd-crt', qty: 300, date: dayOf(1), wastage_pct: 3, status: 'planned', cost: null }))
  orders.push(C({ id: id(), order_no: `PO-${n++}`, product_id: 'prd-bkt', qty: 1000, date: dayOf(2), wastage_pct: 3, status: 'planned', cost: null }))
  const buyers = ['Al-Fatah Wholesale, Lahore', 'Hashmi Traders, Sialkot', 'Rehman Plastic House, Faisalabad', 'City Crockery, Rawalpindi', 'Metro Distributors, Multan']
  const sales: Row[] = []
  let s = 501
  for (let k = 0; k < 18; k++) {
    const p = pick(products), qty = int(1, 8) * 50, rate = Math.round(Number(p.price) * 0.92), d = -int(0, 40), done = d < -3
    sales.push(C({ id: id(), order_no: `SO-${s++}`, customer: pick(buyers), product_id: p.id, qty, rate, date: dayOf(d), status: done ? 'dispatched' : 'pending', paid: done ? (k % 3 === 0 ? Math.round(qty * rate * 0.5) : qty * rate) : 0 }))
  }
  const machines = [
    ['Injection moulding 450T (Haitian)', 'Injection', -40, 50, 'running'], ['Injection moulding 280T', 'Injection', -95, -5, 'running'],
    ['Injection moulding 180T', 'Injection', -20, 70, 'maintenance'], ['Blow moulding machine', 'Blow', -60, 30, 'running'], ['Grinder / crusher', 'Recycling', -15, 75, 'running'], ['Chiller unit', 'Utility', -120, -30, 'down'],
  ].map(([name, type, l, nx, status]) => C({ id: id(), name, type, last_service: dayOf(Number(l)), next_service: dayOf(Number(nx)), status }))
  const expenses = [
    ['Electricity', 'GEPCO industrial bill', 1850000], ['Fuel', 'Generator diesel', 240000], ['Transport', 'Delivery to Lahore', 65000], ['Repairs', 'Mould repair', 120000], ['Staff food', 'Mess', 90000],
  ].map(([category, description, amount]) => C({ id: id(), date: dayOf(-int(2, 25)), category, description, amount, method: 'bank', paid_to: null }))
  return {
    company, employees,
    tables: { mfg_materials: materials, mfg_products: products, mfg_bom: bom, mfg_orders: orders, mfg_sales: sales, mfg_machines: machines, expenses, salary_payments: salaries(cid, employees) } as Record<string, Row[]>,
  }
}
