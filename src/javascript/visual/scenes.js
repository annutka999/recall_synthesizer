// The photographs of RECALL: three small paintings made of code (window light, night street,
// shore), drawn once into an offscreen canvas. They stay in ink, paper and red, like a bad print.
// Nothing here knows about sound: the photograph module decides what is sharp and what is lost.
// They are drawn with a tiny pen over a plain 2D canvas, so no drawing library is needed.

import { mulberry32 } from '../utils.js'

export const SCENE_KINDS = ['tender', 'restless', 'fragment']

const INK = [13, 13, 13]
const PAPER = [236, 232, 222]
const RED = [227, 15, 10]

// the smallest possible drawing API: colours are 0..255 with an optional alpha 0..255
export function createPen(canvas) {
  const ctx = canvas.getContext('2d')
  const color = (r, g, b, a = 255) => `rgba(${r},${g},${b},${a / 255})`
  return {
    width: canvas.width,
    height: canvas.height,
    background: (r, g, b) => {
      ctx.fillStyle = color(r, g, b)
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    },
    fill: (r, g, b, a) => (ctx.fillStyle = color(r, g, b, a)),
    rect: (x, y, w, h) => ctx.fillRect(x, y, w, h),
    ellipse: (x, y, w, h) => {
      ctx.beginPath()
      ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2)
      ctx.fill()
    },
    triangle: (x1, y1, x2, y2, x3, y3) => {
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.lineTo(x3, y3)
      ctx.closePath()
      ctx.fill()
    },
    quad: (x1, y1, x2, y2, x3, y3, x4, y4) => {
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.lineTo(x3, y3)
      ctx.lineTo(x4, y4)
      ctx.closePath()
      ctx.fill()
    },
  }
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))

// generated memories take their picture from the seed
export function sceneFor(theme, seed) {
  if (SCENE_KINDS.includes(theme)) return { kind: theme, seed: 7 }
  return { kind: SCENE_KINDS[seed % SCENE_KINDS.length], seed }
}

export const frameNumber = (theme, seed) => 1 + SCENE_KINDS.indexOf(sceneFor(theme, seed).kind)

function windowLight(g, w, h, rng) {
  g.background(24, 17, 14)
  g.fill(44, 30, 25)
  g.rect(0, 0, w, h * 0.62) // wall
  g.fill(16, 11, 9)
  g.rect(0, h * 0.62, w, h * 0.38) // floor
  const wx = w * (0.52 + rng() * 0.06)
  // light falling on the floor and the wall
  g.fill(...PAPER, 62)
  g.quad(wx, h * 0.62, wx + w * 0.3, h * 0.62, w * 0.98, h, w * 0.18, h)
  g.fill(...PAPER, 22)
  g.quad(wx, h * 0.14, wx + w * 0.3, h * 0.14, wx + w * 0.3, h * 0.62, wx, h * 0.62)
  // the window
  g.fill(...PAPER)
  g.rect(wx, h * 0.12, w * 0.3, h * 0.42)
  g.fill(...INK)
  g.rect(wx + w * 0.148, h * 0.12, w * 0.004, h * 0.42)
  g.rect(wx, h * 0.325, w * 0.3, h * 0.006)
  // curtain: the only red
  g.fill(...RED)
  g.rect(wx - w * 0.035, h * 0.1, w * 0.04, h * 0.5)
  // table and cup
  g.fill(10, 7, 6)
  g.rect(w * 0.1, h * 0.58, w * 0.3, h * 0.035)
  g.rect(w * 0.13, h * 0.615, w * 0.012, h * 0.3)
  g.rect(w * 0.36, h * 0.615, w * 0.012, h * 0.3)
  g.fill(...PAPER)
  g.rect(w * 0.22, h * 0.5, w * 0.05, h * 0.08)
  g.fill(...RED, 190)
  g.ellipse(w * 0.245, h * 0.5, w * 0.05, h * 0.012)
  // a chair seen from behind
  g.fill(8, 6, 5)
  g.rect(w * 0.62, h * 0.55, w * 0.07, h * 0.02)
  g.rect(w * 0.625, h * 0.42, w * 0.012, h * 0.2)
  g.rect(w * 0.675, h * 0.42, w * 0.012, h * 0.2)
  g.rect(w * 0.625, h * 0.42, w * 0.062, h * 0.012)
}

function nightStreet(g, w, h, rng) {
  g.background(...INK)
  const count = 15
  for (let i = 0; i < count; i++) {
    const bw = w / count
    const bh = h * (0.3 + rng() * 0.45)
    const shade = 20 + Math.floor(rng() * 26)
    g.fill(shade, shade - 3, shade - 5)
    g.rect(i * bw, h * 0.82 - bh, bw - 3, bh)
    for (let y = h * 0.82 - bh + 14; y < h * 0.8; y += 22) {
      for (let x = i * bw + 8; x < (i + 1) * bw - 12; x += 16) {
        if (rng() > 0.72) {
          g.fill(...mix(PAPER, RED, rng() > 0.8 ? 1 : 0), 150)
          g.rect(x, y, 8, 11)
        }
      }
    }
  }
  g.fill(...mix(INK, PAPER, 0.08))
  g.rect(0, h * 0.82, w, h * 0.18) // road
  for (let i = 0; i < 26; i++) {
    const y = h * (0.84 + rng() * 0.14)
    const len = w * (0.05 + rng() * 0.3)
    g.fill(...RED, 60 + rng() * 140)
    g.rect(rng() * w, y, len, 2 + rng() * 5)
  }
  // a street lamp with a person under it
  const lx = w * (0.64 + rng() * 0.1)
  g.fill(...PAPER, 36)
  g.triangle(lx, h * 0.3, lx - w * 0.14, h * 0.86, lx + w * 0.14, h * 0.86)
  g.fill(...PAPER)
  g.rect(lx - 3, h * 0.3, 6, h * 0.55)
  g.ellipse(lx, h * 0.3, 26, 16)
  g.fill(4, 3, 3)
  g.rect(lx - w * 0.03, h * 0.72, w * 0.014, h * 0.14)
  g.ellipse(lx - w * 0.023, h * 0.7, w * 0.016, w * 0.016)
}

function shore(g, w, h, rng) {
  for (let y = 0; y < h * 0.56; y++) {
    g.fill(...mix(PAPER, RED, Math.pow(y / (h * 0.56), 1.6) * 0.75))
    g.rect(0, y, w, 1.5)
  }
  const sx = w * (0.46 + rng() * 0.1)
  g.fill(...RED)
  g.ellipse(sx, h * 0.5, h * 0.4, h * 0.4)
  g.fill(...INK)
  g.rect(0, h * 0.56, w, h * 0.44) // water
  for (let i = 0; i < 40; i++) {
    const y = h * 0.57 + i * (h * 0.0105)
    const len = h * 0.2 * (1 - i / 60) * (0.6 + rng() * 0.8)
    g.fill(...RED, 220 - i * 5)
    g.rect(sx - len / 2, y, len, 2.5)
  }
  g.fill(...INK)
  g.rect(0, h * 0.545, w, h * 0.012) // horizon line
  const fx = w * (0.16 + rng() * 0.08)
  g.fill(...INK)
  g.rect(fx, h * 0.82, w * 0.011, h * 0.1) // a small figure, a long shadow
  g.ellipse(fx + w * 0.0055, h * 0.81, w * 0.014, w * 0.014)
  g.fill(...INK, 120)
  g.quad(fx, h * 0.92, fx + w * 0.011, h * 0.92, fx + w * 0.44, h * 0.985, fx + w * 0.4, h * 0.985)
}

const PAINTERS = { tender: windowLight, restless: nightStreet, fragment: shore }

export function paintScene(g, kind, seed) {
  const rng = mulberry32(seed * 977 + 13)
  PAINTERS[kind](g, g.width, g.height, rng)
  // film grain baked into the print
  for (let i = 0; i < 3200; i++) {
    const light = rng() > 0.5
    g.fill(light ? 255 : 0, light ? 255 : 0, light ? 255 : 0, 16 + rng() * 26)
    g.rect(rng() * g.width, rng() * g.height, 1 + rng() * 2, 1 + rng() * 2)
  }
}
