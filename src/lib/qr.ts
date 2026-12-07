import qrcode from 'qrcode-generator'

/** QR code as an SVG data URL. */
export function qrDataUrl(text: string, cell = 4): string {
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  return q.createDataURL(cell, 2)
}

/** What a student card's QR holds: a short prefix plus the student's id. */
export const studentQr = (id: string) => `BHS:${id}`
export const parseStudentQr = (text: string) => (text.startsWith('BHS:') ? text.slice(4) : text.trim())
