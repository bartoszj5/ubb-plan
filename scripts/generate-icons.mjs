// Regenerates every app icon from public/logo.svg: npm run generate-icons
import { copyFile, readFile } from 'node:fs/promises'
import sharp from 'sharp'

const dir = new URL('../public/', import.meta.url)
const file = name => new URL(name, dir)

const rounded = await readFile(file('logo.svg'), 'utf8')
// iOS and Android cut their own corners, so these icons must fill the whole square.
const square = rounded.replace(' rx="116"', '')
if (square === rounded) throw new Error('logo.svg: background corner radius not found')

const png = (svg, size, name, opaque) => {
  const image = sharp(Buffer.from(svg), { density: 144 }).resize(size, size)
  return (opaque ? image.removeAlpha() : image).png({ compressionLevel: 9 }).toFile(file(name).pathname)
}

await Promise.all([
  copyFile(file('logo.svg'), file('icon.svg')),
  copyFile(file('logo.svg'), file('favicon.svg')),
  png(rounded, 64, 'pwa-64x64.png'),
  png(rounded, 192, 'pwa-192x192.png'),
  png(rounded, 512, 'pwa-512x512.png'),
  png(square, 512, 'maskable-icon-512x512.png', true),
  png(square, 180, 'apple-touch-icon-180x180.png', true),
])
