// Keyboard: the bottom row plays the melody (scale degrees), the top-left keys are the memory operations.

import { stage } from './stage.js'
import { state } from './state.js'
import { glideTo } from './glide.js'
import { clamp } from '../utils.js'

const MELODY_KEYS = { z: -2, x: -1, c: 0, v: 1, b: 2, n: 3, m: 4, ',': 5, '.': 6, '/': 7 }

export function initKeyboard({ actions, conductor, togglePlay, reset, nudgePad, buttons, chapterCount }) {
  const held = new Set()
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (e.key === ' ') {
      e.preventDefault()
      return togglePlay()
    }
    if (key in MELODY_KEYS) {
      if (held.has(key)) return
      held.add(key)
      return actions.playLive(MELODY_KEYS[key])
    }
    if (e.repeat && key !== 'arrowleft' && key !== 'arrowright' && key !== 'arrowup' && key !== 'arrowdown') return
    const digit = Number(e.key)
    if (digit >= 1 && digit <= chapterCount) return conductor.select(digit - 1)
    const step = e.shiftKey ? 0.2 : 0.08
    const handlers = {
      q: () => actions.forgetNow(),
      w: () => actions.recall(),
      e: () => buttons.dissolve.click(),
      r: () => buttons.reread.click(),
      t: () => actions.reroll(),
      y: () => buttons.freeze.click(),
      u: () => actions.toggleFixAll(),
      o: () => actions.flash(),
      i: () => buttons.capture.click(),
      a: () => glideTo('fade', clamp(state.fade - 0.15), 500, 'out'),
      s: () => glideTo('fade', clamp(state.fade + 0.15), 500, 'out'),
      d: () => glideTo('drift', clamp(state.drift - 0.15), 500, 'out'),
      f: () => glideTo('drift', clamp(state.drift + 0.15), 500, 'out'),
      arrowleft: () => nudgePad(-step, 0),
      arrowright: () => nudgePad(step, 0),
      arrowup: () => nudgePad(0, step),
      arrowdown: () => nudgePad(0, -step),
      escape: () => reset(),
    }
    if (handlers[key]) {
      e.preventDefault()
      handlers[key]()
    }
  })
  window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()))
  return stage
}
