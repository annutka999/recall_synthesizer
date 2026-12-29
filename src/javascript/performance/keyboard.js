// Keyboard: the bottom row plays the melody (scale degrees), the top-left keys are the memory operations.

import {
  degreeToMidi,
  IMPRINT_BASE,
  midiToLabel,
  modeFromColor
} from '../music/theory.js'
import { stage } from './stage.js'
import { state } from './state.js'
import { glideTo } from './glide.js'
import { clamp } from '../utils.js'

const MELODY_KEYS = {
  z: -2,
  x: -1,
  c: 0,
  v: 1,
  b: 2,
  n: 3,
  m: 4,
  ',': 5,
  '.': 6,
  '/': 7
}

// Use physical positions for the two playing rows in English and Russian.
function keyOf(e) {
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(-1).toLowerCase()
  return { Comma: ',', Period: '.', Slash: '/' }[e.code] ?? e.key.toLowerCase()
}

export function initKeyboard({
  actions,
  conductor,
  selectChapter,
  togglePlay,
  reset,
  nudgePad,
  buttons,
  chapterCount
}) {
  const held = new Set()
  const deck = document.getElementById('keybed')
  let lastScale = null
  let current = null
  const keys = Object.entries(MELODY_KEYS).map(([code, degree]) => {
    const button = document.createElement('button')
    const pitch = document.createElement('span')
    const shortcut = document.createElement('kbd')
    button.type = 'button'
    button.className = 'Keybed__key'
    shortcut.textContent = code.toUpperCase()
    button.append(pitch, shortcut)
    button.setAttribute('aria-keyshortcuts', code)
    deck.append(button)

    let timer
    function play() {
      actions.playLive(degree)
      button.classList.add('is-down')
      clearTimeout(timer)
      timer = setTimeout(() => button.classList.remove('is-down'), 170)
    }
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      play()
    })
    button.addEventListener('click', (e) => {
      if (e.detail === 0) play()
    })
    return { button, pitch, degree, code, play }
  })

  // Pitch labels use the same scale as audition(), including when paused.
  function drawKeys(memory) {
    const mode = modeFromColor(state.color)
    const scale = stage.playing ? stage.scale : mode.scale
    if (scale !== lastScale) {
      for (const key of keys) {
        const note = midiToLabel(degreeToMidi(key.degree, scale, IMPRINT_BASE))
        key.pitch.textContent = note.replace('#', '♯')
        key.button.setAttribute(
          'aria-label',
          'Play ' + note + ' (' + key.code.toUpperCase() + ')'
        )
      }
      lastScale = scale
    }
    const degree = stage.playing ? memory.steps[stage.step]?.deg : null
    const active = degree == null ? null : keys[degree + 2]
    if (current !== active) {
      current?.button.classList.remove('is-sounding')
      active?.button.classList.add('is-sounding')
      current = active
    }
    return stage.playing ? stage.mode : mode.name
  }
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (
      e.target instanceof HTMLElement &&
      e.target.closest('[data-ui-only]') &&
      e.key === 'Enter'
    )
      return
    const archive = document.getElementById('archive')
    if (
      e.key === 'Escape' &&
      (archive.contains(e.target) ||
        archive.getBoundingClientRect().top < window.innerHeight / 2)
    ) {
      e.preventDefault()
      document.querySelector('[data-back]').click()
      return
    }
    const key = keyOf(e)
    if (e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) buttons.play.click()
      return
    }
    if (Object.hasOwn(MELODY_KEYS, key)) {
      if (held.has(key)) return
      held.add(key)
      return keys[MELODY_KEYS[key] + 2].play()
    }
    if (
      e.repeat &&
      key !== 'arrowleft' &&
      key !== 'arrowright' &&
      key !== 'arrowup' &&
      key !== 'arrowdown'
    )
      return
    const digit = Number(e.key)
    if (digit >= 1 && digit <= chapterCount) return selectChapter(digit - 1)
    const step = e.shiftKey ? 0.2 : 0.08
    const handlers = {
      q: () => buttons.forget.click(),
      w: () => buttons.recall.click(),
      e: () => buttons.dissolve.click(),
      r: () => buttons.reread.click(),
      t: () => document.getElementById('rerollButton').click(),
      y: () => buttons.freeze.click(),
      u: () => buttons.pin.click(),
      o: () => document.getElementById('flashButton').click(),
      i: () => buttons.capture.click(),
      a: () => glideTo('fade', clamp(state.fade - 0.15), 500, 'out'),
      s: () => glideTo('fade', clamp(state.fade + 0.15), 500, 'out'),
      d: () => glideTo('drift', clamp(state.drift - 0.15), 500, 'out'),
      f: () => glideTo('drift', clamp(state.drift + 0.15), 500, 'out'),
      arrowleft: () => nudgePad(-step, 0),
      arrowright: () => nudgePad(step, 0),
      arrowup: () => nudgePad(0, step),
      arrowdown: () => nudgePad(0, -step),
      escape: () => reset()
    }
    if (Object.hasOwn(handlers, key)) {
      e.preventDefault()
      handlers[key]()
    }
  })
  window.addEventListener('blur', () => held.clear())
  window.addEventListener('keyup', (e) => held.delete(keyOf(e)))
  return drawKeys
}
