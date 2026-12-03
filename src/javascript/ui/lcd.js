// The screen of the camera. The photograph is drawn underneath (visual/photograph.js);
// this layer draws the notes on top of it as autofocus marks and takes the clicks.
//   click      write a note here (column = step, height = pitch)
//   drag       move it
//   shift      pin or release the note of this column
//   right click or alt  erase

import { stage } from '../performance/stage.js'
import { DEG_MAX, DEG_MIN, STEPS } from '../music/theory.js'

const ROWS = DEG_MAX - DEG_MIN + 1
const RED = '#e30f0a'
const PAPER = '#f1ede3'

export function initLcd(canvas, memory, actions) {
  const ctx = canvas.getContext('2d')
  let width = 1
  let height = 1
  let ratio = 1
  let hover = null
  let dragging = false

  function resize() {
    ratio = Math.min(2, window.devicePixelRatio || 1)
    const rect = canvas.getBoundingClientRect()
    width = rect.width
    height = rect.height
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  const colW = () => width / STEPS
  const rowH = () => height / ROWS
  const locate = (e) => {
    const rect = canvas.getBoundingClientRect()
    const step = Math.floor(((e.clientX - rect.left) / rect.width) * STEPS)
    const deg = DEG_MAX - Math.floor(((e.clientY - rect.top) / rect.height) * ROWS)
    if (step < 0 || step >= STEPS || deg < DEG_MIN || deg > DEG_MAX) return null
    return { step, deg }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('pointerdown', (e) => {
    const cell = locate(e)
    if (!cell) return
    canvas.setPointerCapture(e.pointerId)
    if (e.button === 2 || e.altKey) return actions.clearStep(cell.step)
    if (e.shiftKey) return actions.toggleFixStep(cell.step)
    dragging = true
    actions.editStep(cell.step, cell.deg)
  })
  canvas.addEventListener('pointermove', (e) => {
    hover = locate(e)
    if (dragging && hover) actions.editStep(hover.step, hover.deg)
  })
  canvas.addEventListener('pointerup', () => (dragging = false))
  canvas.addEventListener('pointerleave', () => (hover = null))

  const brackets = (x, y, size, arm) => {
    ctx.beginPath()
    ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
      ctx.moveTo(x + sx * size, y + sy * (size - arm))
      ctx.lineTo(x + sx * size, y + sy * size)
      ctx.lineTo(x + sx * (size - arm), y + sy * size)
    })
    ctx.stroke()
  }

  return {
    draw() {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const cw = colW()
      const rh = rowH()
      const unit = Math.min(cw, rh)

      if (hover) {
        ctx.strokeStyle = 'rgba(241,237,227,0.7)'
        ctx.lineWidth = 1.2
        brackets(hover.step * cw + cw / 2, (DEG_MAX - hover.deg) * rh + rh / 2, unit * 0.46, unit * 0.2)
      }

      memory.steps.forEach((cell, i) => {
        const x = i * cw + cw / 2
        if (cell.ghost !== null) {
          // a forgotten note: an empty ring where it used to be
          ctx.setLineDash([3, 4])
          ctx.strokeStyle = 'rgba(241,237,227,0.55)'
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.arc(x, (DEG_MAX - cell.ghost) * rh + rh / 2, unit * 0.3, 0, Math.PI * 2)
          ctx.stroke()
          ctx.setLineDash([])
        }
        if (cell.deg === null) return
        const y = (DEG_MAX - cell.deg) * rh + rh / 2
        const hit = stage.hits.imprint[i] || 0
        const r = unit * (0.2 + 0.1 * cell.strength + 0.16 * hit)
        ctx.fillStyle = RED
        ctx.globalAlpha = 0.45 + 0.55 * cell.strength
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.strokeStyle = PAPER
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.moveTo(x - r - 5, y)
        ctx.lineTo(x + r + 5, y)
        ctx.moveTo(x, y - r - 5)
        ctx.lineTo(x, y + r + 5)
        ctx.stroke()
        if (cell.fixed) {
          ctx.lineWidth = 2
          brackets(x, y, unit * 0.46, unit * 0.2)
        }
      })

      if (stage.playing && stage.step >= 0) {
        ctx.fillStyle = 'rgba(227,15,10,0.9)'
        ctx.fillRect(stage.step * cw + cw * 0.3, height - 5, cw * 0.4, 3)
      }
    },
  }
}
