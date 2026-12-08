import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows, salaries, staff, type P } from './kit'

export function seedHospitality() {
  const cid = 'demo-hospitality'
  const company: Company = { id: cid, name: 'Pine View Hotel & Restaurant', industry: 'Hotel / restaurant', city: 'Murree', phone: '+92 51 341 0000', address: 'Mall Road, Murree', currency: 'PKR' }
  const people: P[] = [
    ['Zahid Abbasi', 'Rashid Abbasi', 'Management', 'General Manager', 180000], ['Sajid Mehmood', 'Mehmood Abbasi', 'Front office', 'Front Desk Officer', 55000],
    ['Aqsa Noreen', 'Noor Ahmed', 'Front office', 'Receptionist', 48000, 'permanent', 'female'], ['Ustad Riaz', 'Fazal Din', 'Kitchen', 'Head Chef', 110000],
    ['Naveed Akhtar', 'Akhtar Hussain', 'Kitchen', 'Cook', 55000], ['Shabbir Ahmed', 'Bashir Ahmed', 'Restaurant', 'Waiter', 35000],
    ['Waqas Khan', 'Gul Khan', 'Restaurant', 'Waiter', 35000], ['Mumtaz Bibi', 'Ghulam Nabi', 'Housekeeping', 'Housekeeper', 32000, 'permanent', 'female'],
    ['Fiaz Hussain', 'Talib Hussain', 'Housekeeping', 'Room Boy', 30000, 'contract'], ['Raheel Abbasi', 'Jamil Abbasi', 'Maintenance', 'Electrician', 45000],
  ]
  const employees = staff(cid, 'PVH', 'Murree', people, 91)
  reseed(101)
  const { id, C } = rows(cid, 'htl')
  const types: [string, number][] = [['Standard', 9500], ['Deluxe', 14000], ['Family suite', 22000], ['Executive', 28000]]
  const rooms: Row[] = []
  for (const floor of [1, 2, 3]) for (let k = 1; k <= 6; k++) {
    const [type, rate] = k <= 3 ? types[0] : k <= 5 ? types[1] : types[floor === 3 ? 3 : 2]
    rooms.push(C({ id: `room-${floor}0${k}`, number: `${floor}0${k}`, type, floor: String(floor), rate, status: 'vacant' }))
  }
  const guests = ['Ali Raza family', 'Mr. & Mrs. Usman Tariq', 'Hassan Javed', 'Dr. Sana Malik', 'Faraz Ahmed', 'Nadia Hussain', 'Bilal Chaudhry family', 'Kashif Mehmood', 'Ayesha Siddiqui', 'Omer Farooq', 'Junaid Iqbal', 'Rabia Anwar family', 'Shahzad Akram', 'Maria Khan', 'Imtiaz Ali']
  const bookings: Row[] = []
  // past stays this month and last month
  for (let k = 0; k < 150; k++) {
    const r = pick(rooms), inD = -int(2, 40), n = int(1, 4)
    bookings.push(C({ id: id(), guest: pick(guests), phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, cnic: null, room_id: r.id, check_in: dayOf(inD), check_out: dayOf(Math.min(inD + n, -1)), rate: r.rate, extras: pick([0, 0, 2500, 4800, 7200]), advance: Number(r.rate), source: pick(['Walk-in', 'Phone', 'Booking.com', 'Booking.com', 'Corporate']), status: 'out' }))
  }
  // in house now
  for (const r of rooms) {
    const x = rnd()
    if (x < 0.55) {
      const inD = -int(0, 2)
      bookings.push(C({ id: id(), guest: pick(guests), phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, cnic: null, room_id: r.id, check_in: dayOf(inD), check_out: dayOf(inD + int(1, 3) > 0 ? inD + int(1, 3) : 0), rate: r.rate, extras: pick([0, 1800, 3500]), advance: Number(r.rate), source: pick(['Walk-in', 'Phone', 'Booking.com']), status: 'in' }))
      r.status = 'occupied'
    } else if (x < 0.68) r.status = 'cleaning'
    else if (x < 0.72) r.status = 'maintenance'
  }
  for (let k = 0; k < 4; k++) { const r = rooms.filter((x) => x.status === 'vacant')[k]; if (r) bookings.push(C({ id: id(), guest: pick(guests), phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, cnic: null, room_id: r.id, check_in: dayOf(k < 2 ? 0 : k), check_out: dayOf(k + 2), rate: r.rate, extras: 0, advance: k % 2 ? 0 : 5000, source: pick(['Phone', 'Booking.com']), status: 'booked' })) }
  const dish = (name: string, category: string, price: number) => C({ id: id(), name, category, price, cost: Math.round(price * (0.3 + rnd() * 0.12)), available: true })
  const menu = [
    dish('Chicken karahi (full)', 'Karahi', 2400), dish('Mutton karahi (full)', 'Karahi', 3800), dish('Chicken white karahi', 'Karahi', 2600),
    dish('Chicken tikka', 'BBQ', 650), dish('Seekh kabab (4)', 'BBQ', 720), dish('Malai boti', 'BBQ', 850), dish('Mixed grill platter', 'BBQ', 3200),
    dish('Chicken biryani', 'Rice', 550), dish('Mutton pulao', 'Rice', 900), dish('Daal mash', 'Curry', 480), dish('Palak paneer', 'Curry', 620),
    dish('Naan', 'Bread', 60), dish('Garlic naan', 'Bread', 120), dish('Roghni naan', 'Bread', 90),
    dish('Club sandwich', 'Fast food', 850), dish('Zinger burger', 'Fast food', 690), dish('French fries', 'Fast food', 350),
    dish('Doodh patti chai', 'Drinks', 180), dish('Kashmiri chai', 'Drinks', 300), dish('Fresh lime', 'Drinks', 250), dish('Soft drink 500ml', 'Drinks', 150), dish('Mineral water 1.5L', 'Drinks', 120),
    dish('Gajar halwa', 'Dessert', 450), dish('Kheer', 'Dessert', 350), dish('Breakfast (paratha, omelette, chai)', 'Breakfast', 750),
  ]
  const orders: Row[] = [], lines: Row[] = []
  let no = 3001
  for (let d = -30; d <= 0; d++) {
    const n = d === 0 ? int(8, 14) : int(18, 34)
    for (let k = 0; k < n; k++) {
      const oid = id(); let total = 0, items = 0
      for (let j = 0; j < int(2, 5); j++) {
        const m = pick(menu), qty = m.category === 'Bread' || m.category === 'Drinks' ? int(2, 6) : int(1, 2)
        total += qty * Number(m.price); items += qty
        lines.push(C({ id: id(), sale_id: oid, item_id: m.id, name: m.name, qty, rate: m.price, amount: qty * Number(m.price) }))
      }
      orders.push(C({ id: oid, bill_no: `R-${no++}`, date: dayOf(d), customer_id: null, type: pick(['Dine-in', 'Dine-in', 'Dine-in', 'Takeaway', 'Room service', 'Delivery']), subtotal: total, discount: 0, total, paid: total, method: pick(['cash', 'cash', 'card', 'easypaisa']), items_count: items }))
    }
  }
  const expenses = [
    ['Kitchen supplies', 'Meat and chicken (weekly)', 185000], ['Kitchen supplies', 'Vegetables and dairy', 64000], ['Gas', 'LPG cylinders', 48000], ['Electricity', 'IESCO bill', 210000], ['Laundry', 'Linen washing', 38000], ['Repairs', 'Geyser repair room 205', 12000],
  ].map(([category, description, amount]) => C({ id: id(), date: dayOf(-int(2, 25)), category, description, amount, method: 'cash', paid_to: null }))
  return {
    company, employees,
    tables: { htl_rooms: rooms, htl_bookings: bookings, htl_menu: menu, htl_orders: orders, htl_order_lines: lines, expenses, salary_payments: salaries(cid, employees) } as Record<string, Row[]>,
  }
}
