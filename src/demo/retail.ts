import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows, salaries, staff, type P } from './kit'

export function seedRetail() {
  const cid = 'demo-retail'
  const company: Company = { id: cid, name: 'Madina Super Mart', industry: 'Retail / shops', city: 'Faisalabad', phone: '+92 41 2600 000', address: 'D Ground, Faisalabad', currency: 'PKR' }
  const people: P[] = [
    ['Haji Muhammad Yousuf', 'Abdul Majeed', 'Management', 'Store Manager', 120000], ['Asad Mehmood', 'Mehmood Ali', 'Sales', 'Cashier', 45000],
    ['Sana Kausar', 'Ghulam Nabi', 'Sales', 'Cashier', 42000, 'permanent', 'female'], ['Bilal Ahmed', 'Nazir Ahmed', 'Store', 'Stock Keeper', 40000],
    ['Waqas Ali', 'Sharif', 'Store', 'Helper', 32000, 'daily_wage'], ['Junaid Khan', 'Akbar Khan', 'Delivery', 'Delivery Rider', 35000, 'contract'],
    ['Rizwan Haider', 'Haider Ali', 'Accounts', 'Accountant', 70000], ['Mariam Bibi', 'Ashraf', 'Sales', 'Sales Girl', 34000, 'permanent', 'female'],
  ]
  const employees = staff(cid, 'MSM', 'Faisalabad', people, 31)
  reseed(41)
  const { id, C } = rows(cid, 'rt')
  const cat: [string, [string, number][]][] = [
    ['Grocery', [['Basmati Rice 5kg', 2350], ['Sugar 1kg', 165], ['Atta 10kg', 1180], ['Daal Chana 1kg', 340], ['Daal Masoor 1kg', 390], ['Cooking Oil 5L', 2950], ['Banaspati Ghee 1kg', 560], ['Red Chilli 200g', 260], ['Salt 800g', 60], ['Tea 950g', 1650], ['Haldi 200g', 180], ['Chickpeas 1kg', 380]]],
    ['Beverages', [['Cola 1.5L', 200], ['Lemon Soda 1.5L', 190], ['Mango Juice 1L', 320], ['Mineral Water 1.5L', 110], ['Mineral Water 500ml', 60], ['Energy Drink 250ml', 250], ['Orange Drink 1L', 280]]],
    ['Dairy', [['Milk Pack 1L', 290], ['Yogurt 1kg', 260], ['Butter 200g', 590], ['Cheese Slices', 650], ['Cream 200ml', 230], ['Eggs (dozen)', 390]]],
    ['Snacks', [['Potato Chips Large', 150], ['Nimko 250g', 220], ['Biscuits Family Pack', 140], ['Cake Rusk', 280], ['Chocolate Bar', 120], ['Peanuts 200g', 200], ['Cup Noodles', 110]]],
    ['Personal care', [['Soap Bar', 140], ['Shampoo 400ml', 990], ['Toothpaste 150g', 360], ['Face Wash', 520], ['Hair Oil 200ml', 340], ['Shaving Cream', 380]]],
    ['Household', [['Washing Powder 1kg', 470], ['Dishwash Bar', 90], ['Floor Cleaner 1L', 420], ['Tissue Box', 160], ['Bleach 1L', 260], ['Garbage Bags', 250]]],
  ]
  const products: Row[] = []
  let code = 8961000100000
  for (const [category, list] of cat) for (const [name, price] of list) {
    const stock = int(-1, 9) <= 0 ? int(0, 6) : int(12, 140)
    products.push(C({ id: id(), name, barcode: String(code += 7), category, unit: 'pcs', cost: Math.round(price * (0.8 + rnd() * 0.08)), price, stock, reorder: 10 }))
  }
  const custNames = ['Ahmed Raza', 'Shahid Iqbal', 'Ghulam Abbas', 'Nasreen Akhtar', 'Tariq Jameel', 'Rubina Kausar', 'Imtiaz Hussain', 'Khalid Mehmood', 'Faisal Saeed', 'Zubaida Bibi', 'Arif Butt', 'Saima Noreen']
  const customers = custNames.map((name) => C({ id: id(), name, phone: `030${int(0, 9)}-${int(1000000, 9999999)}`, area: pick(['Peoples Colony', 'Madina Town', 'Gulberg', 'Samanabad', 'Jinnah Colony']), credit_limit: pick([10000, 20000, 30000]) }))
  const sales: Row[] = [], lines: Row[] = [], payments: Row[] = [], purchases: Row[] = [], cash: Row[] = []
  let n = 1000
  for (let d = -21; d <= 0; d++) {
    const date = dayOf(d)
    let cashSales = 0
    const bills = d === 0 ? 7 : int(8, 13)
    for (let b = 0; b < bills; b++) {
      const sid = id()
      let total = 0, count = 0
      for (let k = int(1, 4); k > 0; k--) {
        const p = pick(products)
        const qty = int(1, 3)
        total += qty * Number(p.price); count += qty
        lines.push(C({ id: id(), sale_id: sid, item_id: p.id, name: p.name, qty, rate: p.price, amount: qty * Number(p.price) }))
      }
      const credit = rnd() < 0.15
      const cust = credit || rnd() < 0.2 ? pick(customers) : null
      const method = credit ? 'cash' : pick(['cash', 'cash', 'cash', 'easypaisa', 'jazzcash', 'card'])
      const paid = credit ? Math.round(total * pick([0, 0, 0.5])) : total
      if (method === 'cash') cashSales += paid
      sales.push(C({ id: sid, bill_no: `INV-${++n}`, date, customer_id: cust?.id ?? null, type: null, subtotal: total, discount: 0, total, paid, method, items_count: count }))
    }
    if (d % 4 === 0 && d < 0) {
      const c = pick(customers)
      const amount = pick([2000, 3000, 5000])
      payments.push(C({ id: id(), customer_id: c.id, customer_name: c.name, date, amount, method: 'cash' }))
      cashSales += amount
    }
    if (d % 6 === 0) {
      const p = pick(products)
      purchases.push(C({ id: id(), supplier: pick(['Metro Cash & Carry', 'Al-Fatah Distributors', 'Punjab Traders', 'Nestle Distributor']), date, product_id: p.id, qty: 48, cost: p.cost, total: 48 * Number(p.cost) }))
    }
    if (d < 0) {
      const expenses = int(0, 3) * 500
      const short = pick([0, 0, 0, -200, 100, -500])
      cash.push(C({ id: id(), date, opening: 10000, expenses, counted: 10000 + cashSales - expenses + short, note: short < 0 ? 'Short, checking with cashier' : null }))
    }
  }
  const expenses = [
    ['Rent', 'Shop rent', 180000], ['Electricity', 'FESCO bill', 64000], ['Staff food', 'Lunch for staff', 18000], ['Transport', 'Loader rent', 9000],
  ].map(([category, description, amount]) => C({ id: id(), date: dayOf(-int(2, 25)), category, description, amount, method: 'cash', paid_to: null }))
  return {
    company, employees,
    tables: { rt_products: products, rt_customers: customers, rt_sales: sales, rt_sale_lines: lines, rt_payments: payments, rt_purchases: purchases, rt_cash: cash, expenses, salary_payments: salaries(cid, employees) } as Record<string, Row[]>,
  }
}
