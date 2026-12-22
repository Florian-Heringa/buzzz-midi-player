// Generates the web app's icons from resources/icons/icon.png (npm run pwa-icons). Run it again
// after changing the icon, and commit the results: the web build serves them from resources/.
import { resolve } from 'path'
import sharp from 'sharp'

const dir = resolve('resources/icons')
const source = resolve(dir, 'icon.png')

// A full-bleed background in the icon's own colours: sampled just inside the four corners of its
// rounded square, then interpolated (and extended) linearly across the whole image.
const background = async (size) => {
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const at = (x, y) => [0, 1, 2].map((c) => data[(y * info.width + x) * info.channels + c])
  const [lo, hi] = [170, 854]
  const [tl, tr, bl, br] = [at(lo, lo), at(hi, lo), at(lo, hi), at(hi, hi)]
  const pixels = Buffer.alloc(size * size * 3)
  for (let y = 0; y < size; y++) {
    const v = ((y / size) * 1024 - lo) / (hi - lo)
    for (let x = 0; x < size; x++) {
      const u = ((x / size) * 1024 - lo) / (hi - lo)
      for (let c = 0; c < 3; c++) {
        const top = tl[c] + (tr[c] - tl[c]) * u
        const bottom = bl[c] + (br[c] - bl[c]) * u
        pixels[(y * size + x) * 3 + c] = Math.max(0, Math.min(255, top + (bottom - top) * v))
      }
    }
  }
  return sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer()
}

const resized = (size) => sharp(source).resize(size, size).png({ compressionLevel: 9 })

await resized(192).toFile(resolve(dir, 'pwa-192.png'))
await resized(512).toFile(resolve(dir, 'pwa-512.png'))
await resized(48).toFile(resolve(dir, 'favicon.png'))

// Maskable (Android crops it to a circle or other shape): the inside of the rounded square,
// without its border and shadow, faded into that background. The clef
// and sharps stay inside the central safe zone.
const inset = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
    <rect width="100%" height="100%" fill="#000"/>
    <rect x="124" y="124" width="776" height="776" rx="130" fill="#fff"/>
  </svg>`
)
const mask = await sharp(inset).blur(10).extractChannel(0).png().toBuffer()
const rgb = await sharp(source).removeAlpha().png().toBuffer()
const inside = await sharp(rgb).joinChannel(mask).png().toBuffer()
const maskableIcon = sharp(await background(1024)).composite([{ input: inside, blend: 'over' }])
await sharp(await maskableIcon.png().toBuffer())
  .resize(512, 512)
  .png({ compressionLevel: 9 })
  .toFile(resolve(dir, 'maskable-512.png'))

// iOS rounds the corners itself and shows transparency as black, so it gets the full-bleed one.
await sharp(await maskableIcon.png().toBuffer())
  .resize(180, 180)
  .flatten({ background: '#3f6ad0' })
  .png({ compressionLevel: 9 })
  .toFile(resolve(dir, 'apple-touch-icon.png'))

console.log('Wrote pwa-192, pwa-512, maskable-512, apple-touch-icon and favicon to', dir)
