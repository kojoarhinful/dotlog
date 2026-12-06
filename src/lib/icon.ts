/**
 * Icons arrive as data URLs from the server, then get redrawn here before they
 * are encrypted. The redraw makes them small and strips anything unusual the
 * original file carried.
 */

import { fromBase64, toBase64 } from './crypto'

const STORED_PREFIX = 'data:image/png;base64,'
const SVG_PREFIX = /^data:image\/svg\+xml;base64,/i
const SOURCE =
  /^data:image\/(png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon|svg\+xml);base64,/i
const MAX_STORED = 20_000
const MAX_SVG_PIXELS = 512
const SIZE = 32

/** Only the exact shape produced by shrinkIcon may be rendered. */
export function isStoredIcon(value: string): boolean {
  if (!value.startsWith(STORED_PREFIX)) return false
  const body = value.slice(STORED_PREFIX.length)
  if (!body || body.length > MAX_STORED) return false
  return /^[A-Za-z0-9+/]+={0,2}$/.test(body)
}

function attr(tag: string, name: string): string {
  const match = new RegExp(
    `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i',
  ).exec(tag)
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim()
}

function pixels(value: string): number {
  const match = /^([\d.]+)(?:px)?$/i.exec(value)
  const number = match ? Number(match[1]) : 0
  return Number.isFinite(number) && number > 0 ? number : 0
}

/** Svg favicons often declare only a viewBox, which leaves nothing to draw. */
function sizeSvg(source: string): string {
  if (!SVG_PREFIX.test(source)) return source

  let markup: string
  try {
    markup = new TextDecoder().decode(
      fromBase64(source.slice(source.indexOf(',') + 1)),
    )
  } catch {
    return ''
  }

  const tag = /<svg\b[^>]*>/i.exec(markup)?.[0]
  if (!tag) return ''

  let width = pixels(attr(tag, 'width'))
  let height = pixels(attr(tag, 'height'))

  if (!width || !height) {
    const box = attr(tag, 'viewBox').split(/[\s,]+/).map(Number)
    if (
      box.length === 4 &&
      box.every(Number.isFinite) &&
      box[2] > 0 &&
      box[3] > 0
    ) {
      width = box[2]
      height = box[3]
    }
  }

  if (!width || !height) {
    width = SIZE
    height = SIZE
  }

  const scale = Math.min(1, MAX_SVG_PIXELS / Math.max(width, height))
  const sized = tag
    .replace(/\s+width\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '')
    .replace(/\s+height\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, '')
    .replace(
      /<svg\b/i,
      `<svg width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`,
    )

  const bytes = new TextEncoder().encode(markup.replace(tag, () => sized))
  return `data:image/svg+xml;base64,${toBase64(bytes)}`
}

/** Returns '' when the bytes cannot be decoded, so the letter tile shows instead. */
export async function shrinkIcon(raw: string): Promise<string> {
  const source = sizeSvg(raw)
  if (!SOURCE.test(source)) return ''

  const image = new Image()
  image.src = source

  try {
    await image.decode()
  } catch {
    return ''
  }

  if (!image.naturalWidth || !image.naturalHeight) return ''

  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (!context) return ''

  const ratio = Math.min(SIZE / image.naturalWidth, SIZE / image.naturalHeight)
  const width = Math.max(1, Math.round(image.naturalWidth * ratio))
  const height = Math.max(1, Math.round(image.naturalHeight * ratio))

  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.clearRect(0, 0, SIZE, SIZE)
  context.drawImage(
    image,
    Math.round((SIZE - width) / 2),
    Math.round((SIZE - height) / 2),
    width,
    height,
  )

  try {
    const result = canvas.toDataURL('image/png')
    return isStoredIcon(result) ? result : ''
  } catch {
    return ''
  }
}
