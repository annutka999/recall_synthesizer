// The screen of the camera. The photograph is drawn underneath (visual/photograph.js);
// this layer draws the notes on top of it as autofocus marks and takes the clicks.
//   click      write a note here (column = step, height = pitch)
//   drag       move it
//   shift      pin or release the note of this column
//   right click or alt  erase

import { stage } from '../performance/stage.js'
import { DEG_MAX, DEG_MIN, STEPS } from '../music/theory.js'

const ROWS = DEG_MAX - DEG_MIN + 1
const RED = '#ff754b'
const PAPER = '#f1ede3'

export function initLcd(canvas, memory, actions) {
  const ctx = canvas.getContext('2d')
  let width = 1
  let height = 1
  let ratio = 1
  let hover = null
  let dragging = false
  let lastEdited = null

  function resize() {
    // Actual local geometry; CSS handles scaling. Avoid a retina-sized overlay.
    ratio = 1
    width = canvas.clientWidth
    height = canvas.clientHeight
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
    const deg =
      DEG_MAX - Math.floor(((e.clientY - rect.top) / rect.height) * ROWS)
    if (step < 0 || step >= STEPS || deg < DEG_MIN || deg > DEG_MAX) return null
    return { step, deg }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  const edit = (cell) => {
    const key = `${cell.step}:${cell.deg}`
    if (key === lastEdited) return
    lastEdited = key
    actions.editStep(cell.step, cell.deg)
  }
  const endDrag = () => {
    dragging = false
    lastEdited = null
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button === 1) return
    const cell = locate(e)
    if (!cell) return
    canvas.setPointerCapture(e.pointerId)
    if (e.button === 2 || e.altKey) return actions.clearStep(cell.step)
    if (e.shiftKey) return actions.toggleFixStep(cell.step)
    dragging = true
    lastEdited = null
    edit(cell)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return
    hover = locate(e)
    if (dragging && hover) edit(hover)
  })
  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener('lostpointercapture', endDrag)
  canvas.addEventListener('pointerleave', () => (hover = null))

  const brackets = (x, y, size, arm) => {
    ctx.beginPath()
    ;[
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].forEach(([sx, sy]) => {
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

      // The sixteen steps and four beats share the same columns as the photograph.
      for (let i = 0; i < STEPS; i++) {
        ctx.fillStyle = i % 4 === 0 ? '#fff7e462' : '#fff7e425'
        ctx.fillRect(Math.round(i * cw), 0, i % 4 === 0 ? 1.5 : 1, height)
      }
      if (stage.playing && stage.step >= 0) {
        ctx.fillStyle = '#fff9d421'
        ctx.fillRect(stage.step * cw, 0, cw, height)
        ctx.fillStyle = '#ffd2a7'
        ctx.fillRect(stage.step * cw, 0, 2, height)
      }
      if (hover) {
        ctx.strokeStyle = 'rgba(241,237,227,0.7)'
        ctx.lineWidth = 1.2
        brackets(
          hover.step * cw + cw / 2,
          (DEG_MAX - hover.deg) * rh + rh / 2,
          unit * 0.46,
          unit * 0.2
        )
      }

      memory.steps.forEach((cell, i) => {
        const x = i * cw + cw / 2
        const lostDegree =
          cell.ghost ?? (cell.deg === null ? memory.origin[i] : null)
        if (lostDegree != null) {
          const y = (DEG_MAX - lostDegree) * rh + rh / 2
          ctx.setLineDash([4, 3])
          ctx.strokeStyle = '#ffd5b9'
          ctx.lineWidth = 1.4
          ctx.strokeRect(x - cw * 0.34, y - 6, cw * 0.68, 12)
          ctx.setLineDash([])
        }
        if (cell.deg === null) return
        const y = (DEG_MAX - cell.deg) * rh + rh / 2
        const hit = stage.hits.imprint[i] || 0
        // A note has the width of one step. Its light follows the actual attack.
        const w = Math.round(cw * 0.74)
        const h = Math.round(10 + cell.strength * 5 + hit * 3)
        const left = Math.round(x - w / 2)
        const top = Math.round(y - h / 2)
        ctx.globalAlpha = 0.5 + cell.strength * 0.5
        ctx.fillStyle = '#170f0bd4'
        ctx.fillRect(left - 1.5, top - 1.5, w + 3, h + 3)
        ctx.fillStyle = cell.fixed ? PAPER : hit > 0.08 ? '#ffdc9a' : RED
        ctx.fillRect(left, top, w, h)
        ctx.fillStyle = '#ffffff75'
        ctx.fillRect(left, top, w, 1.5)
        if (cell.fixed) {
          ctx.fillStyle = '#9f2812'
          ctx.fillRect(left + 4, top + 3, 3, h - 6)
        }
        ctx.globalAlpha = 1
      })

      if (stage.playing && stage.step >= 0) {
        ctx.fillStyle = 'rgba(227,15,10,0.9)'
        ctx.fillRect(stage.step * cw + cw * 0.3, height - 5, cw * 0.4, 3)
      }
    }
  }
}
