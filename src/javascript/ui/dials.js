// Dials: every continuous setting of the instrument is a dial on the camera.
// Drag up or down to turn, scroll to nudge, double click to put it back.
// A dial is bound to a parameter by id, or by a function when the parameter depends on
// something else (the three small dials follow the selected voice).

import { PARAMS, setParam, state } from '../performance/state.js'

const TURN = 270 // degrees from minimum to maximum

export function createDial(el, { param, name, sub }) {
  const idOf = typeof param === 'function' ? param : () => param
  el.innerHTML = `<span class="Dial__scale"></span>
    <span class="Dial__cap"><i class="Dial__mark"></i></span>
    <span class="Dial__name">${name ?? ''}</span><span class="Dial__sub">${sub ?? ''}</span>`
  const nameEl = el.querySelector('.Dial__name')
  const subEl = el.querySelector('.Dial__sub')
  let startY = 0
  let startValue = 0

  el.addEventListener('pointerdown', (e) => {
    startY = e.clientY
    startValue = state[idOf()]
    el.setPointerCapture(e.pointerId)
    el.classList.add('is-turning')
  })
  el.addEventListener('pointermove', (e) => {
    if (!el.hasPointerCapture(e.pointerId)) return
    setParam(idOf(), startValue + (startY - e.clientY) / (e.shiftKey ? 700 : 190))
  })
  const release = () => el.classList.remove('is-turning')
  el.addEventListener('pointerup', release)
  el.addEventListener('pointercancel', release)
  el.addEventListener('dblclick', () => setParam(idOf(), PARAMS[idOf()].value))
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      setParam(idOf(), state[idOf()] - Math.sign(e.deltaY) * 0.03)
    },
    { passive: false },
  )

  return {
    render() {
      const id = idOf()
      el.style.setProperty('--v', state[id])
      if (el.dataset.param !== id) {
        // a dial that follows the selected voice: its hint changes with it
        el.dataset.param = id
        el.dataset.hint = PARAMS[id].hint
      }
    },
    rename(newName, newSub) {
      nameEl.textContent = newName
      subEl.textContent = newSub
    },
  }
}

export const TURN_DEGREES = TURN
