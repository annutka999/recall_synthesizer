// The body of the camera: voices, memory dial, A/M switch, chapter wheel and the sixteen exposures.
// Everything here only turns clicks into calls to the model; nothing makes sound by itself.

import { PARAMS, setParam, state } from '../performance/state.js'
import { stage } from '../performance/stage.js'
import { STEPS } from '../music/theory.js'
import { $ } from '../utils.js'
import { createDial } from './dials.js'

// what the three small dials mean for each voice
export const VOICES = {
  imprint: { level: 'lvlImprint', title: 'Imprint · darkroom', params: ['touch', 'blur', 'echo'] },
  reconstruction: { level: 'lvlRecon', title: 'Reconstruction · double exposure', params: ['density', 'grit', 'shiver'] },
  residue: { level: 'lvlResidue', title: 'Residue · latent image', params: ['depth', 'layers', 'sub'] },
}
const MEMORIES = ['tender', 'restless', 'fragment']
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

export function initCamera({ actions, conductor, chapterCount }) {
  // ───────── the four lens dials and the two top dials ─────────
  const dials = []
  document.querySelectorAll('.Dial[data-param]').forEach((el) => {
    dials.push({ id: el.dataset.param, dial: createDial(el, { param: el.dataset.param, name: el.dataset.name, sub: el.dataset.sub }) })
  })

  // ───────── voices: select, set the level, and the three small dials follow ─────────
  let selected = 'imprint'
  const miniDials = [...document.querySelectorAll('.Dial--mini')].map((el, slot) =>
    createDial(el, { param: () => VOICES[selected].params[slot], name: '', sub: '' }),
  )
  const renderVoices = () => {
    document.querySelectorAll('.Voice').forEach((el) => {
      const voice = VOICES[el.dataset.voice]
      el.classList.toggle('is-selected', el.dataset.voice === selected)
      el.style.setProperty('--level', state[voice.level])
    })
    miniDials.forEach((dial, slot) => {
      const id = VOICES[selected].params[slot]
      dial.rename(PARAMS[id].label, '')
      dial.render()
    })
    $('voiceCaption').textContent = VOICES[selected].title
  }
  document.querySelectorAll('.Voice').forEach((el) => {
    const disc = el.querySelector('.Voice__disc')
    const id = VOICES[el.dataset.voice].level
    let startY = 0
    let startValue = 0
    let moved = false
    disc.addEventListener('pointerdown', (e) => {
      startY = e.clientY
      startValue = state[id]
      moved = false
      disc.setPointerCapture(e.pointerId)
    })
    disc.addEventListener('pointermove', (e) => {
      if (!disc.hasPointerCapture(e.pointerId)) return
      if (Math.abs(startY - e.clientY) > 4) moved = true
      if (moved) setParam(id, startValue + (startY - e.clientY) / 150)
    })
    disc.addEventListener('pointerup', () => {
      if (!moved) {
        selected = el.dataset.voice
        renderVoices()
      }
    })
    disc.addEventListener('wheel', (e) => {
      e.preventDefault()
      setParam(id, state[id] - Math.sign(e.deltaY) * 0.04)
    }, { passive: false })
  })

  // ───────── memory dial: tender, restless, fragment ─────────
  const memoryDial = $('memoryDial')
  const renderMemory = () => {
    const index = MEMORIES.indexOf(stage.theme)
    memoryDial.style.setProperty('--turn', index < 0 ? 2 : index - 1)
    $('memoryName').textContent = index < 0 ? 'New' : MEMORIES[index]
  }
  memoryDial.addEventListener('click', () => {
    const index = MEMORIES.indexOf(stage.theme)
    actions.loadTheme(MEMORIES[(index + 1) % MEMORIES.length])
  })

  // ───────── A / M switch ─────────
  const autoSwitch = $('autoSwitch')
  autoSwitch.addEventListener('click', () => conductor.setAuto(!stage.auto))
  const renderSwitch = () => autoSwitch.classList.toggle('is-manual', !stage.auto)

  // ───────── film advance lever ─────────
  const lever = $('rerollButton')
  lever.addEventListener('click', () => {
    lever.classList.add('is-pulled')
    setTimeout(() => lever.classList.remove('is-pulled'), 380)
  })

  // ───────── the wheel: chapters around the play button ─────────
  const wheel = $('wheel')
  const ticks = ROMAN.slice(0, chapterCount).map((numeral, i) => {
    const tick = document.createElement('button')
    tick.className = 'Wheel__tick'
    tick.textContent = numeral
    const angle = ((-125 + i * 50) * Math.PI) / 180
    tick.style.left = `${50 + 41 * Math.sin(angle)}%`
    tick.style.top = `${50 - 41 * Math.cos(angle)}%`
    tick.addEventListener('click', () => conductor.select(i))
    wheel.append(tick)
    return tick
  })

  // ───────── sixteen exposures ─────────
  const stepsEl = $('steps')
  const cells = Array.from({ length: STEPS }, (_, i) => {
    const cell = document.createElement('button')
    cell.className = 'Steps__cell'
    cell.innerHTML = `<span>${i + 1}</span>`
    cell.addEventListener('click', () => actions.toggleFixStep(i))
    stepsEl.append(cell)
    return cell
  })

  renderVoices()
  return {
    renderParam(id) {
      dials.forEach((d) => d.id === id && d.dial.render())
      miniDials.forEach((d) => d.render())
      renderVoices()
    },
    renderAll() {
      dials.forEach((d) => d.dial.render())
      renderVoices()
    },
    // called every animation frame
    draw(memory) {
      renderMemory()
      renderSwitch()
      ticks.forEach((tick, i) => tick.classList.toggle('is-active', i === stage.chapter && (stage.playing || stage.bar > 0)))
      memory.steps.forEach((step, i) => {
        const cell = cells[i]
        const strength = step.deg === null ? 0 : step.fixed ? 1 : Math.round(step.strength * 20) / 20
        const key = `${strength}|${step.ghost !== null}|${step.fixed}|${stage.playing && stage.step === i}`
        if (cell.dataset.key === key) return // nothing changed: leave the DOM alone
        cell.dataset.key = key
        cell.classList.toggle('is-note', step.deg !== null)
        cell.classList.toggle('is-ghost', step.ghost !== null)
        cell.classList.toggle('is-fixed', step.fixed)
        cell.classList.toggle('is-now', stage.playing && stage.step === i)
        cell.style.setProperty('--s', strength)
      })
    },
  }
}
