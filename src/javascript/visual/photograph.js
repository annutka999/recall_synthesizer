// The photograph: the memory shown as a picture. The picture is cut into sixteen columns,
// one for every step of the memory plate.
//   a note that sounds        -> its column is sharp (as sharp as the note is strong)
//   a note that fades         -> its column blurs
//   a forgotten note (ghost)  -> its column goes soft and red, a double image stays behind
//   a pinned note             -> its column stays crisp and gets a black tick
//   dissolve                  -> the print breaks up into paper
// Dust is film grain, tension is red burning into the print, recall is a flash.
// This file only reads the model (memory, stage, state); it never changes the music.

import { STEPS } from '../music/theory.js'
import { createPen, frameNumber, paintScene, sceneFor } from './scenes.js'

const W = 960 // the print is painted at this size and then scaled to the screen
const H = 600
const SOFT_W = 48 // the blurred copy: 3 pixels per column, scaled up = soft
const SOFT_H = 30
const BLOCKS_X = 32
const BLOCKS_Y = 20

const makeCanvas = (width, height) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

// the same block always disappears first: a stable pseudo-random number per block
const blockNoise = (x, y) => {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return n - Math.floor(n)
}

export function initPhotograph({ container, memory, stage, state }) {
  const screen = makeCanvas(W, H)
  screen.className = 'Photo__surface'
  container.appendChild(screen)
  const ctx = screen.getContext('2d')

  const sharp = makeCanvas(W, H)
  const soft = makeCanvas(SOFT_W, SOFT_H)
  const softCtx = soft.getContext('2d')
  softCtx.imageSmoothingQuality = 'high'
  let paintedKey = ''
  let raf = 0

  // film grain: random black and white specks, made once, stamped every frame at a random offset
  const grain = makeCanvas(256, 256)
  const grainCtx = grain.getContext('2d')
  for (let i = 0; i < 2600; i++) {
    grainCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.45)'
    grainCtx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6)
  }

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const rect = container.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return
    screen.width = Math.round(rect.width * ratio)
    screen.height = Math.round(rect.height * ratio)
  }
  new ResizeObserver(resize).observe(container)
  resize()

  function repaint() {
    const { kind, seed } = sceneFor(stage.theme, stage.seed)
    const key = `${kind}:${seed}`
    if (key === paintedKey) return
    paintedKey = key
    paintScene(createPen(sharp), kind, seed)
    softCtx.clearRect(0, 0, SOFT_W, SOFT_H)
    softCtx.drawImage(sharp, 0, 0, SOFT_W, SOFT_H)
  }

  const slice = (image, i, srcW, srcH, dx, dy, dw, dh, alpha) => {
    ctx.globalAlpha = alpha
    ctx.drawImage(image, (i * srcW) / STEPS, 0, srcW / STEPS, srcH, dx, dy, dw, dh)
    ctx.globalAlpha = 1
  }

  function draw(now) {
    repaint()
    const cw = screen.width
    const ch = screen.height
    const colW = cw / STEPS
    const t = now / 1000
    ctx.imageSmoothingEnabled = true
    ctx.fillStyle = '#0d0d0d'
    ctx.fillRect(0, 0, cw, ch)

    for (let i = 0; i < STEPS; i++) {
      const cell = memory.steps[i]
      const present = cell.deg !== null
      const clarity = !present ? 0 : cell.fixed ? 1 : Math.min(1, cell.strength)
      const ghost = cell.ghost !== null
      const dx = i * colW + Math.sin(t * 1.3 + i * 1.7) * state.drift * 5

      // 1. the blurred base: what is left when the details are gone
      slice(soft, i, SOFT_W, SOFT_H, dx, 0, colW + 1, ch, 1)

      // 2. forgotten: the column turns red and leaves a double image next to itself
      if (ghost) {
        slice(sharp, i, W, H, dx + 7 + state.drift * 10, 3, colW + 1, ch, 0.4)
        ctx.globalCompositeOperation = 'multiply'
        ctx.fillStyle = 'rgba(227,15,10,0.5)'
        ctx.fillRect(dx, 0, colW + 1, ch)
        ctx.globalCompositeOperation = 'source-over'
      }

      // 3. the sharp print, as strong as the note
      if (clarity > 0.02) slice(sharp, i, W, H, dx, 0, colW + 1, ch, Math.pow(clarity, 1.3))

      // 4. the note sounds: the column lights up
      const hit = stage.hits.imprint[i] || 0
      if (hit > 0.02) {
        ctx.fillStyle = `rgba(255,244,236,${hit * 0.28})`
        ctx.fillRect(dx, 0, colW + 1, ch)
      }
      if (stage.playing && stage.step === i) {
        ctx.fillStyle = '#e30f0a'
        ctx.fillRect(dx, 0, colW + 1, ch * 0.012)
      }
      if (cell.fixed) {
        ctx.fillStyle = '#0d0d0d'
        ctx.fillRect(dx + colW * 0.18, ch - ch * 0.03, colW * 0.64, ch * 0.018)
        ctx.fillStyle = '#e30f0a'
        ctx.fillRect(dx + colW * 0.18, ch - ch * 0.03, colW * 0.18, ch * 0.018)
      }
    }

    // dissolve (and everything forgotten for good): the print turns into paper
    const loss = Math.max(memory.dissolve, state.fade * 0.25)
    if (loss > 0.01) {
      ctx.fillStyle = 'rgba(236,232,222,0.93)'
      const bw = cw / BLOCKS_X
      const bh = ch / BLOCKS_Y
      for (let bx = 0; bx < BLOCKS_X; bx++) {
        if (memory.steps[Math.floor((bx / BLOCKS_X) * STEPS)].fixed) continue
        for (let by = 0; by < BLOCKS_Y; by++) {
          if (blockNoise(bx, by) < loss) ctx.fillRect(bx * bw, by * bh, bw + 1, bh + 1)
        }
      }
    }

    const wash = (rgb, alpha) => {
      ctx.fillStyle = `rgba(${rgb},${alpha})`
      ctx.fillRect(0, 0, cw, ch)
    }
    if (state.distance > 0.2) wash('236,232,222', (state.distance - 0.2) * 0.5) // far away
    if (state.tension > 0.02) wash('227,15,10', state.tension * 0.27) // red burns in
    if (stage.shock > 0.01) wash('255,240,232', stage.shock * 0.78) // recall flash
    if (stage.dip > 0.01) wash('236,232,222', stage.dip * 0.58) // underwater

    // dust: film grain on top of everything, one stamp of a pre-made noise texture
    const grainAlpha = 0.35 + state.dust * 1.1
    ctx.globalAlpha = Math.min(1, grainAlpha)
    ctx.drawImage(grain, -Math.random() * 64, -Math.random() * 64, cw + 64, ch + 64)
    ctx.globalAlpha = 1
  }

  let last = 0
  let interval = 33 // about 30 frames per second is plenty for a photograph
  const loop = (now) => {
    raf = requestAnimationFrame(loop)
    if (now - last < interval) return
    last = now
    draw(now)
  }
  raf = requestAnimationFrame(loop)

  // a small copy of what the screen shows right now: one frame of the film roll
  function snapshot(target) {
    const t = target.getContext('2d')
    t.drawImage(screen, 0, 0, screen.width, screen.height, 0, 0, target.width, target.height)
  }

  return {
    snapshot,
    // a slow computer: redraw the photograph only a few times per second so the music keeps its time
    setLite: (on) => (interval = on ? 200 : 33),
    frameLabel: () => `Frame ${String(frameNumber(stage.theme, stage.seed)).padStart(2, '0')} / 03`,
    dispose: () => cancelAnimationFrame(raf),
  }
}
