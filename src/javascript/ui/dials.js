// Dials: every continuous setting of the instrument is a dial on the camera.
// Drag up or down to turn, scroll to nudge, double click to put it back.
// A dial is bound to a parameter by id, or by a function when the parameter depends on
// something else (the three small dials follow the selected voice).

import { PARAMS, setParam, state } from '../performance/state.js'

const TURN = 270 // degrees from minimum to maximum

const HINTS = {
  distance: 'Focus · Move from a dry, close bell to a distant reverberation',
  tension: 'Aperture · Raise tension and bring in the pulse above 45%',
  color: 'Exposure · Change the musical mode at the next bar',
  dust: 'ISO · Change the grain of the photograph',
  fade: 'Age · Increase how fast unpinned notes fade',
  drift: 'Speed · Let notes move between pitches and steps'
}
export function createDial(el, { param, name, sub }) {
  const idOf = typeof param === 'function' ? param : () => param
  el.innerHTML = `<span class="Dial__scale"></span>
    <span class="Dial__cap"><i class="Dial__mark"></i></span>
    <span class="Dial__name">${name ?? ''}</span><span class="Dial__sub">${sub ?? ''}</span>`
  el.setAttribute('role', 'slider')
  el.setAttribute('tabindex', '0')
  el.setAttribute('aria-valuemin', '0')
  el.setAttribute('aria-valuemax', '100')
  const nameEl = el.querySelector('.Dial__name')
  const subEl = el.querySelector('.Dial__sub')
  let lastId, lastShown
  let startY = 0
  let startValue = 0

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    startY = e.clientY
    startValue = state[idOf()]
    el.setPointerCapture(e.pointerId)
    el.classList.add('is-turning')
  })
  el.addEventListener('pointermove', (e) => {
    if (!el.hasPointerCapture(e.pointerId)) return
    setParam(
      idOf(),
      startValue + (startY - e.clientY) / (e.shiftKey ? 700 : 190)
    )
  })
  const release = () => el.classList.remove('is-turning')
  el.addEventListener('pointerup', release)
  el.addEventListener('pointercancel', release)
  el.addEventListener('lostpointercapture', release)
  el.addEventListener('dblclick', () => setParam(idOf(), PARAMS[idOf()].value))
  el.addEventListener(
    'wheel',
    (e) => {
      if (!e.deltaY || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      setParam(idOf(), state[idOf()] - Math.sign(e.deltaY) * 0.03)
    },
    { passive: false }
  )

  el.addEventListener('keydown', (e) => {
    const delta = {
      ArrowUp: 0.03,
      ArrowRight: 0.03,
      ArrowDown: -0.03,
      ArrowLeft: -0.03
    }[e.key]
    if (delta === undefined) return
    e.preventDefault()
    e.stopPropagation()
    setParam(idOf(), state[idOf()] + delta)
  })
  return {
    render() {
      const id = idOf()
      const shown = Math.round(state[id] * 100)
      if (id === lastId && lastShown === shown) return
      el.style.setProperty('--v', state[id])
      el.dataset.value = shown + '%'
      el.setAttribute('aria-valuenow', String(shown))
      lastShown = shown
      if (id !== lastId) {
        lastId = id
        el.setAttribute('aria-label', PARAMS[id].label)
        el.dataset.param = id
        el.setAttribute('aria-description', HINTS[id] ?? PARAMS[id].hint ?? '')
      }
    },
    rename(newName, newSub) {
      if (nameEl.textContent !== newName) nameEl.textContent = newName
      if (subEl.textContent !== newSub) subEl.textContent = newSub
    }
  }
}

export const TURN_DEGREES = TURN
