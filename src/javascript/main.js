// RECALL: wiring. Builds the model, starts the audio on the first click and runs the screen loop.

import * as Tone from 'tone'
import { $, formatClock } from './utils.js'
import { onParam, resetParams, setParam, state } from './performance/state.js'
import { stage } from './performance/stage.js'
import { createAudio, deriveSound } from './audio/engine.js'
import { createMemory, countNotes, loadTheme } from './music/memory.js'
import { THEMES } from './music/themes.js'
import { createActions } from './performance/actions.js'
import { createConductor } from './performance/conductor.js'
import { createSequencer } from './audio/sequencer.js'
import { createRecorder } from './audio/recorder.js'
import { initKeyboard } from './performance/keyboard.js'
import { CHAPTERS } from './music/score.js'
import { initCamera } from './ui/camera.js'
import { initLcd } from './ui/lcd.js'
import { emotionWord } from './ui/emotion.js'
import { initPhotograph } from './visual/photograph.js'
import { createRoll, paintPrints } from './visual/prints.js'

const DESIGN_WIDTH = 1600 // the camera is drawn on a 1600 x 900 board and scaled to the window
const DESIGN_HEIGHT = 900

// writing the same text again still costs a layout: only write what changed
const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}

export function initRecall() {
  let audio = null
  let sequencer = null
  let applyQueued = false

  const memory = createMemory()
  loadTheme(memory, THEMES.tender.steps)

  // ───────── messages on the screen of the camera ─────────
  const messageEl = $('hudMessage')
  let message = ''
  let messageUntil = 0
  let hover = ''
  const log = (tag, text) => {
    message = `${tag} · ${text}`
    messageUntil = performance.now() + 3600
  }

  const actions = createActions({ memory, getAudio: () => audio, stage, state, log })
  const conductor = createConductor({ stage, actions, log, seek: (bar) => sequencer.seek(bar) })

  // ───────── the camera ─────────
  paintPrints(document.querySelector('.Masthead__prints'))
  const camera = initCamera({ actions, conductor, chapterCount: CHAPTERS.length })
  const lcd = initLcd($('notesCanvas'), memory, actions)
  const photo = initPhotograph({ container: $('photoCanvas'), memory, stage, state })
  const roll = createRoll($('roll'), (canvas) => photo.snapshot(canvas))

  const buttons = {
    play: $('playButton'),
    dissolve: $('dissolveButton'),
    reread: $('rereadButton'),
    freeze: $('freezeButton'),
    capture: $('captureButton'),
    pin: $('pinButton'),
    recall: $('recallButton'),
    forget: $('forgetButton'),
  }

  // scale the board to the window
  const workshop = $('workshop')
  const board = $('camera')
  function fit() {
    const style = getComputedStyle(workshop)
    const inner = workshop.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const k = inner / DESIGN_WIDTH
    board.style.transform = `scale(${k})`
    workshop.style.height = `${DESIGN_HEIGHT * k}px`
  }
  new ResizeObserver(fit).observe(workshop)
  fit()

  // ───────── audio start (needs a click) ─────────
  async function ensureRunning() {
    if (audio) return
    document.body.classList.add('is-loading')
    message = 'TUNING · the camera is loading its film'
    messageUntil = performance.now() + 60000
    await Tone.start()
    audio = await createAudio()
    stage.loaded = true
    audio.apply(deriveSound(state))
    sequencer = createSequencer({
      getAudio: () => audio, memory, stage, state, actions, conductor, log, onFinish: () => reset(true),
    })
    messageUntil = 0
    document.body.classList.remove('is-loading', 'is-idle')
  }

  async function togglePlay() {
    await ensureRunning()
    if (stage.playing) {
      sequencer.pause()
      log('PAUSE', 'the memory waits')
    } else {
      if (stage.finished) reset(false)
      sequencer.start()
      if (sequencer.bar === 0) log('PLAY', 'a memory begins')
    }
  }

  function reset(finished = false) {
    if (!audio) return
    sequencer.reset()
    conductor.reset()
    audio.silence()
    audio.fadeIn()
    resetParams()
    loadTheme(memory, THEMES.tender.steps)
    stage.theme = 'tender'
    stage.seed = 0
    memory.trace.fill(0)
    memory.dissolve = 0
    memory.dissolveRate = 0
    Object.assign(stage, { reread: false, frozen: false, capture: false, dissolving: false, finished: false })
    stage.pending.recall = false
    if (!finished) {
      roll.clear()
      log('RESET', 'back to the beginning')
    }
  }

  // REC keeps its state in a detached element; the camera shows it as a red light
  const recState = document.createElement('span')
  const recorder = createRecorder({ button: recState, ensureRunning, getAudio: () => audio, log })
  $('recButton').addEventListener('click', () => recorder.toggle())
  $('stopButton').addEventListener('click', () => reset(false))
  buttons.play.addEventListener('click', togglePlay)

  // ───────── buttons ─────────
  $('rerollButton').addEventListener('click', () => actions.reroll())
  $('flashButton').addEventListener('click', () => actions.flash())
  buttons.recall.addEventListener('click', () => actions.recall())
  buttons.forget.addEventListener('click', () => actions.forgetNow())
  buttons.dissolve.addEventListener('click', () => actions.dissolve(stage.dissolving ? 0 : 0.125))
  buttons.reread.addEventListener('click', () => actions.reread(!stage.reread))
  buttons.freeze.addEventListener('click', async () => {
    await ensureRunning()
    actions.freeze(!stage.frozen)
  })
  buttons.pin.addEventListener('click', () => actions.toggleFixAll())
  buttons.capture.addEventListener('click', () => actions.setCapture(!stage.capture))

  // the arrow keys turn the exposure (left, right) and aperture (up, down) dials
  const nudgePad = (dx, dy) => {
    setParam('color', state.color + dx)
    setParam('tension', state.tension + dy)
  }
  initKeyboard({ actions, conductor, togglePlay, reset: () => reset(false), buttons, nudgePad, chapterCount: CHAPTERS.length })

  // ───────── hints appear on the screen of the camera ─────────
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-hint]')
    hover = el ? el.dataset.hint : ''
  })

  // ───────── parameters → sound and screen ─────────
  onParam((id) => {
    camera.renderParam(id)
    if (!audio || applyQueued) return
    applyQueued = true
    requestAnimationFrame(() => {
      applyQueued = false
      audio.apply(deriveSound(state))
    })
  })
  camera.renderAll()

  // ───────── screen loop ─────────
  let lastBar = -1
  let lastNow = 0
  let slowFrames = 0
  let lite = false

  function frame(now) {
    // if the screen cannot keep up, protect the music: draw the photograph less often
    if (lastNow && !lite) {
      slowFrames = now - lastNow > 110 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
      if (slowFrames > 25) {
        lite = true
        photo.setLite(true)
        log('LITE', 'slow screen: the photograph redraws less often')
      }
    }
    lastNow = now
    camera.draw(memory)
    lcd.draw()

    // one frame of the film roll for every bar that is played
    if (stage.playing && stage.bar !== lastBar) {
      lastBar = stage.bar
      roll.add(CHAPTERS[stage.chapter].name.toLowerCase())
    }
    if (!stage.playing && stage.bar === 0) lastBar = -1

    setText($('hudClock'), formatClock(sequencer?.seconds ?? 0))
    setText($('hudFrame'), `${photo.frameLabel()} · Bar ${String(stage.bar + 1).padStart(2, '0')} · ${stage.mode}`)
    setText($('hudWord'), emotionWord())
    setText($('hudCaption'), stage.playing || stage.bar > 0 ? CHAPTERS[stage.chapter].caption : 'press play. something is about to be remembered')
    const text = hover || (now < messageUntil ? message : '')
    setText(messageEl, text)
    messageEl.classList.toggle('is-visible', Boolean(text))
    const recording = recState.classList.contains('is-recording')
    $('recDot').classList.toggle('is-on', recording)
    $('recButton').classList.toggle('is-active', recording)
    $('finderLight').classList.toggle('is-on', stage.capture)

    buttons.dissolve.classList.toggle('is-active', stage.dissolving)
    buttons.reread.classList.toggle('is-active', stage.reread)
    buttons.freeze.classList.toggle('is-active', stage.frozen)
    buttons.capture.classList.toggle('is-active', stage.capture)
    buttons.recall.classList.toggle('is-pending', stage.pending.recall)
    buttons.play.classList.toggle('is-playing', stage.playing)
    const allPinned = memory.steps.every((c) => c.deg === null || c.fixed) && countNotes(memory) > 0
    setText(buttons.pin.querySelector('.Op__name'), allPinned ? 'Release' : 'Pin all')
    buttons.pin.classList.toggle('is-active', allPinned)

    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  window.recall = { state, stage, memory, actions, conductor, roll, get sequencer() { return sequencer }, get audio() { return audio } }
}
