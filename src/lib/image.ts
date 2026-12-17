/** Shrink a photo to a small square JPEG (about 20-40 KB) so it can be stored with the record. */
export function resizeImage(file: File, size = 360, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const side = Math.min(img.width, img.height)
      const c = document.createElement('canvas')
      c.width = c.height = size
      const ctx = c.getContext('2d')!
      // Centre crop to a square (keeps the face in the middle).
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2.6, side, side, 0, 0, size, size)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image')) }
    img.src = url
  })
}

/** Logo: keep the whole picture, fit inside a box, PNG to keep transparency. */
export function fitImage(file: File, max = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/png'))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image')) }
    img.src = url
  })
}

/** Receipt or bill photo: keep it readable (up to 1280 px) but small enough to store (about 100-250 KB). */
export function shrinkReceipt(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const draw = (max: number, q: number) => {
        const k = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
        const ctx = c.getContext('2d')!
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(img, 0, 0, c.width, c.height)
        return c.toDataURL('image/jpeg', q)
      }
      let out = draw(1280, 0.72)
      if (out.length > 450_000) out = draw(1000, 0.6)
      if (out.length > 650_000) out = draw(800, 0.5)
      URL.revokeObjectURL(url)
      resolve(out)
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image. Use a photo (JPG or PNG).')) }
    img.src = url
  })
}
