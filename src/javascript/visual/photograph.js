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
import { mulberry32 } from '../utils.js'
import { describeExposure } from './memory-view.js'
import { drawScene, photographsReady, imageCanvas, revision } from './scenes.js'

const W = 960 // the print is painted at this size and then scaled to the screen
const H = 342
const SOFT_W = 64 // the blurred copy: 3 pixels per column, scaled up = soft
const SOFT_H = 23
const HAZE_W = 184
const HAZE_H = 66

export function initPhotograph({ container, memory, stage, state }) {
  const screen = imageCanvas(W, H)
  screen.className = 'Photo__surface'
  container.appendChild(screen)
  const ctx = screen.getContext('2d')

  const sharp = imageCanvas(W, H)
  const previous = imageCanvas(W, H)
  const shadow = previous.getContext('2d')
  let chapter = -1
  let transition = 0
  const soft = imageCanvas(SOFT_W, SOFT_H)
  const hazy = imageCanvas(HAZE_W, HAZE_H)
  const hazyCtx = hazy.getContext('2d')
  hazyCtx.imageSmoothingQuality = 'high'
  const softCtx = soft.getContext('2d')
  softCtx.imageSmoothingQuality = 'high'
  let paintedKey = ''
  let drawnAt = 0
  let visualLoss = 0
  const visualClarity = Array(STEPS).fill(null)
  const visualGhost = Array(STEPS).fill(0)
  const grainRandom = mulberry32(8172)
  // Dust stays in the emulsion: the random generator is local and never used by music.
  const stains = Array.from({ length: STEPS }, () => ({
    y: 0.23 + grainRandom() * 0.55,
    spread: 0.48 + grainRandom() * 0.32
  }))

  // film grain: random black and white specks, made once, stamped every frame at a random offset
  const grain = imageCanvas(256, 256)
  const grainCtx = grain.getContext('2d')
  for (let i = 0; i < 2600; i++) {
    grainCtx.fillStyle =
      grainRandom() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.45)'
    grainCtx.fillRect(
      grainRandom() * 256,
      grainRandom() * 256,
      1 + grainRandom() * 1.6,
      1 + grainRandom() * 1.6
    )
  }

  let lite = false
  function setLite(on) {
    if (lite === on) return
    lite = on
    screen.width = lite ? 720 : W
    screen.height = lite ? 256 : H
    last = -Infinity
  }

  function repaint(now) {
    const current = stage.chapter
    const zoom =
      stage.theme === 'generated'
        ? 1.03 + (stage.seed % 13) * 0.01
        : { tender: 1, restless: 1.13, fragment: 1.26 }[stage.theme] || 1
    const key = `${revision}:${current}:${zoom}:${photographsReady()}`
    if (key === paintedKey) return
    paintedKey = key
    if (current !== chapter) {
      transition = chapter < 0 || !stage.playing ? 0 : now
      chapter = current
      visualClarity.fill(null)
      visualGhost.fill(0)
      visualLoss = memory.dissolve
    }
    drawScene(sharp.getContext('2d'), current, 0, 0, W, H, zoom)
    // Chapter six remembers the opening shot. The same bench takes its place.
    drawScene(shadow, current === 5 ? 0 : Math.max(0, current - 1), 0, 0, W, H)
    softCtx.clearRect(0, 0, SOFT_W, SOFT_H)
    softCtx.drawImage(sharp, 0, 0, SOFT_W, SOFT_H)
    hazyCtx.clearRect(0, 0, HAZE_W, HAZE_H)
    hazyCtx.drawImage(sharp, 0, 0, HAZE_W, HAZE_H)
  }

  const slice = (image, i, srcW, srcH, dx, dy, dw, dh, alpha) => {
    ctx.globalAlpha = alpha
    ctx.drawImage(
      image,
      (i * srcW) / STEPS,
      0,
      srcW / STEPS,
      srcH,
      dx,
      dy,
      dw,
      dh
    )
    ctx.globalAlpha = 1
  }

  function draw(now, exposing = false) {
    repaint(now)
    const cw = screen.width
    const ch = screen.height
    const colW = cw / STEPS
    const t = now / 1000
    const dt = drawnAt ? Math.max(0, Math.min(250, now - drawnAt)) : 33
    drawnAt = now
    const ease = 1 - Math.exp(-dt / 160)
    ctx.imageSmoothingEnabled = true
    ctx.fillStyle = '#0d0d0d'
    ctx.fillRect(0, 0, cw, ch)

    const inTransition =
      transition && !exposing ? Math.max(0, 1 - (now - transition) / 1100) : 0
    const residual = Math.min(1, memory.trace.reduce((a, b) => a + b, 0) / 6)
    for (let i = 0; i < STEPS; i++) {
      const cell = memory.steps[i]
      const { clarity: target, trace: traceTarget } = describeExposure(
        cell,
        memory.origin[i]
      )
      visualClarity[i] =
        cell.fixed || visualClarity[i] === null
          ? target
          : visualClarity[i] + (target - visualClarity[i]) * ease
      visualGhost[i] += (traceTarget - visualGhost[i]) * ease
      const clarity =
        visualClarity[i] *
        (cell.fixed || cell.deg === null
          ? 1
          : 0.69 + 0.31 * Math.min(1, state.lvlImprint / 0.72))
      const trace = visualGhost[i]
      const dx = i * colW
      const shift = cell.fixed
        ? 0
        : Math.sin(t * 1.1 + i * 1.7) * state.drift * 4

      // Optical defocus in two stages instead of a digital mosaic. A deliberate rest
      // preserves the actual photograph; only a fading or missing note loses detail.
      ctx.save()
      ctx.beginPath()
      ctx.rect(dx, 0, colW + 0.5, ch)
      ctx.clip()
      slice(soft, i, SOFT_W, SOFT_H, dx, 0, colW + 1, ch, 1)
      if (clarity > 0.015) {
        slice(
          hazy,
          i,
          HAZE_W,
          HAZE_H,
          dx,
          0,
          colW + 1,
          ch,
          Math.min(1, clarity * 2)
        )
        slice(sharp, i, W, H, dx, 0, colW + 1, ch, Math.pow(clarity, 1.5))
      }
      // Reconstruction is the second exposure, moving with the actual sequencer hits.
      const attack = stage.hits.recon[i] || 0
      const echo =
        state.lvlRecon * (0.07 + attack * 0.34 + state.tension * 0.085)
      if (echo > 0.01 && !cell.fixed) {
        slice(
          sharp,
          i,
          W,
          H,
          dx + (stage.reread ? -1 : 1) * (3 + state.drift * 15),
          shift,
          colW + 1,
          ch,
          echo
        )
      }
      // Residue keeps a latent fragment of the previous chapter in lost strips.
      const after = state.lvlResidue * (0.15 + 0.39 * residual) * trace
      if (after > 0.005 && !cell.fixed)
        slice(previous, i, W, H, dx, 0, colW + 1, ch, after)
      // The latent image is a soft double exposure, with a warm chemical light leak.
      if (trace > 0.015) {
        slice(
          hazy,
          i,
          HAZE_W,
          HAZE_H,
          dx + 3 + shift,
          2,
          colW + 1,
          ch,
          0.38 * trace
        )
        const leak = ctx.createLinearGradient(dx, 0, dx + colW, ch)
        leak.addColorStop(0, `rgba(129,47,29,${0.55 * trace})`)
        leak.addColorStop(0.55, `rgba(234,187,137,${0.43 * trace})`)
        leak.addColorStop(1, `rgba(72,36,31,${0.32 * trace})`)
        ctx.fillStyle = leak
        ctx.fillRect(dx, 0, colW + 1, ch)
      }
      ctx.restore()

      // Fine photographic contact-sheet divisions, not a permanent piano-roll grid.
      ctx.fillStyle = 'rgba(238,226,209,0.09)'
      ctx.fillRect(dx, 0, 0.7, ch)

      // 4. the note sounds: the column lights up
      const hit = stage.hits.imprint[i] || 0
      if (hit > 0.02) {
        ctx.fillStyle = `rgba(255,244,236,${hit * 0.36 * state.lvlImprint})`
        ctx.fillRect(dx, 0, colW + 1, ch)
      }
      if (stage.playing && stage.step === i) {
        ctx.fillStyle = '#e30f0a'
        ctx.fillRect(dx, 0, colW + 1, ch * 0.012)
        ctx.fillStyle = 'rgba(255,223,178,0.24)'
        ctx.fillRect(i * colW, 0, 1.5, ch)
      }
      if (cell.fixed) {
        ctx.fillStyle = '#0d0d0d'
        ctx.fillRect(dx + colW * 0.18, ch - ch * 0.03, colW * 0.64, ch * 0.018)
        ctx.fillStyle = '#e30f0a'
        ctx.fillRect(dx + colW * 0.18, ch - ch * 0.03, colW * 0.18, ch * 0.018)
      }
    }

    // The emulsion fades into warm photographic paper rather than square pixels.
    // The loss comes directly from the model, while fixed columns remain intact.
    visualLoss += (memory.dissolve - visualLoss) * (1 - Math.exp(-dt / 420))
    if (visualLoss > 0.005) {
      for (let i = 0; i < STEPS; i++) {
        if (memory.steps[i].fixed) continue
        const { y, spread } = stains[i]
        const dx = i * colW
        const wash = ctx.createRadialGradient(
          dx + colW / 2,
          ch * y,
          0,
          dx + colW / 2,
          ch * y,
          ch * spread
        )
        const alpha = Math.min(0.81, visualLoss * 0.81)
        wash.addColorStop(0, `rgba(234,219,191,${alpha})`)
        wash.addColorStop(0.7, `rgba(232,218,194,${alpha * 0.86})`)
        wash.addColorStop(1, `rgba(232,218,194,${alpha * 0.6})`)
        ctx.fillStyle = wash
        ctx.fillRect(dx, 0, colW + 1, ch)
      }
    }

    ctx.globalAlpha = 1
    const wash = (rgb, alpha) => {
      ctx.fillStyle = `rgba(${rgb},${alpha})`
      ctx.fillRect(0, 0, cw, ch)
    }
    // A final recall overlays the original goodbye on the empty platform.
    const apparition =
      stage.chapter === 5
        ? Math.min(0.44, residual * state.lvlResidue * 0.14 + stage.shock * 0.4)
        : 0
    if (inTransition > 0 || apparition > 0.005) {
      ctx.globalAlpha = Math.min(1, Math.max(inTransition, apparition))
      ctx.drawImage(previous, 0, 0, cw, ch)
      ctx.globalAlpha = 1
    }
    // Exposure changes the photographic temperature without touching the sound.
    if (state.color < 0.5) wash('49,71,95', (0.5 - state.color) * 0.19)
    else wash('237,199,137', (state.color - 0.5) * 0.12)
    if (state.distance > 0.2) wash('236,232,222', (state.distance - 0.2) * 0.28) // far away
    if (state.tension > 0.02) wash('227,15,10', state.tension * 0.17) // red burns in
    if (!exposing && stage.shock > 0.01) wash('255,240,232', stage.shock * 0.78) // recall flash
    if (stage.dip > 0.01) wash('236,232,222', stage.dip * 0.58) // underwater

    // dust: film grain on top of everything, one stamp of a pre-made noise texture
    const grainAlpha = 0.13 + state.dust * 0.65
    ctx.globalAlpha = Math.min(1, grainAlpha)
    ctx.drawImage(
      grain,
      -32 - Math.sin(t * 0.7) * 18,
      -32 - Math.cos(t * 0.8) * 18,
      cw + 64,
      ch + 64
    )
    ctx.globalAlpha = 1
  }

  // The main UI drives the photo once per visual tick. No competing RAF loop.
  let last = -Infinity
  function render(now, playing = false, force = false) {
    const interval = lite ? 100 : playing ? 45 : 65
    if (!force && now - last < interval) return false
    last = now
    draw(now)
    return true
  }

  // a small copy of what the screen shows right now: one frame of the film roll
  function snapshot(target) {
    const now = performance.now()
    // Even a jump followed immediately by Flash must expose the requested scene.
    if (
      chapter !== stage.chapter ||
      (transition && now - transition < 1100) ||
      stage.shock > 0.01
    ) {
      draw(now, true)
      last = -Infinity
    }
    const t = target.getContext('2d')
    t.drawImage(
      screen,
      0,
      0,
      screen.width,
      screen.height,
      0,
      0,
      target.width,
      target.height
    )
  }

  return {
    snapshot,

    render,
    setLite,
    frameLabel: () => `Frame 0${stage.chapter + 1} / 06`,
    dispose: () => screen.remove()
  }
}
