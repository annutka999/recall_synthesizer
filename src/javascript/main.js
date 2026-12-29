// RECALL: wiring. Builds the model, starts the audio on the first click and runs the screen loop.

import * as Tone from 'tone'
import { $, formatClock } from './utils.js'
import {
  onParam,
  PARAMS,
  resetParams,
  setParam,
  state
} from './performance/state.js'
import { stage } from './performance/stage.js'
import { createAudio, deriveSound } from './audio/engine.js'
import { createControlQueue } from './audio/updates.js'
import { createMemory, countNotes, loadTheme } from './music/memory.js'
import { THEMES } from './music/themes.js'
import { createActions } from './performance/actions.js'
import { createConductor } from './performance/conductor.js'
import { createSequencer } from './audio/sequencer.js'
import { createRecorder } from './audio/recorder.js'
import { initKeyboard } from './performance/keyboard.js'
import { CHAPTERS, TOTAL_SECONDS } from './music/score.js'
import { BAR_SECONDS, STEP_SECONDS } from './music/theory.js'
import { STORY, initPhotoInput } from './visual/scenes.js'
import { cancelGlide } from './performance/glide.js'
import { initPhysicalCamera } from './ui/physical.js'
import { initCamera } from './ui/camera.js'
import { initLcd } from './ui/lcd.js'
import { emotionWord } from './ui/emotion.js'
import { initPhotograph } from './visual/photograph.js'
import { createRoll, createTimeline } from './visual/prints.js'
import { describeExposure, describePhotograph } from './visual/memory-view.js'

const DESIGN_WIDTH = 1672 // native photographic body coordinates

// writing the same text again still costs a layout: only write what changed
const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}

export function initRecall() {
  let audio = null
  let sequencer = null
  let loading = null
  let playPending = false
  let generation = 0
  let freshRoll = true
  let controlUntil = 0
  const diagnostics = {
    ticks: 0,
    late: 0,
    errors: 0,
    minLeadMs: Infinity,
    slowFrames: 0
  }
  const applyQueue = createControlQueue({
    flush: () => {
      if (audio) audio.apply(deriveSound(state))
    }
  })
  function recordTiming(event) {
    if (event.error) {
      diagnostics.errors++
      return
    }
    diagnostics.ticks++
    const lead = event.leadSeconds * 1000
    diagnostics.minLeadMs = Math.min(diagnostics.minLeadMs, lead)
    if (lead < 8) diagnostics.late++
  }

  const memory = createMemory()
  loadTheme(memory, THEMES.tender.steps)

  // ───────── messages on the screen of the camera ─────────
  const messageEl = $('hudMessage')
  let message = ''
  let messageUntil = 0
  const log = (tag, text) => {
    if (tag.startsWith('CHAPTER')) return
    message = `${tag} · ${text}`
    messageUntil = performance.now() + 1800
  }

  const actions = createActions({
    memory,
    getAudio: () => audio,
    stage,
    state,
    log
  })
  const conductor = createConductor({
    stage,
    actions,
    log,
    seek(bar) {
      sequencer?.seek(bar)
      displayTime = bar * BAR_SECONDS
      lastBar = -1
    }
  })

  // ───────── the camera ─────────
  const timeline = createTimeline(selectChapter)
  const camera = initCamera({
    actions,
    conductor,
    selectChapter,
    chapterCount: CHAPTERS.length
  })
  // The first note can also be the gesture that unlocks the audio context.
  const playable = { ...actions }
  function afterUnlock(fn) {
    const token = generation
    ensureRunning()
      .then(() => {
        if (token === generation) fn()
      })
      .catch(() => {}) // ensureRunning reports audio errors on the camera.
  }
  playable.playLive = (degree) => {
    if (stage.loaded) return actions.playLive(degree)
    afterUnlock(() => actions.playLive(degree))
  }
  let previewId = 0
  playable.editStep = (step, degree) => {
    // Apply edits synchronously. A slow audio unlock must never bring back a
    // note that has already been erased or play a whole drag at once.
    actions.editStep(step, degree)
    if (stage.loaded) return
    const id = ++previewId
    afterUnlock(() => {
      if (
        id === previewId &&
        memory.steps[step].deg === degree &&
        !stage.playing
      ) {
        actions.audition(degree)
      }
    })
  }
  const lcd = initLcd($('notesCanvas'), memory, playable)
  const photo = initPhotograph({
    container: $('photoCanvas'),
    memory,
    stage,
    state
  })
  const roll = createRoll(photo.snapshot, stage, () => freshRoll)
  const returnToCamera = () => {
    $('playButton').focus({ preventScroll: true })
    $('instrument').scrollIntoView({ block: 'start' })
  }
  document
    .querySelectorAll('[data-back]')
    .forEach((button) => button.addEventListener('click', returnToCamera))
  initPhotoInput({
    stage,
    log,
    onChange: () => {
      photo.render(performance.now(), stage.playing, true)
      roll.redraw()
    }
  })
  $('startScore').addEventListener('click', () => buttons.play.click())

  const buttons = {
    play: $('playButton'),
    dissolve: $('dissolveButton'),
    reread: $('rereadButton'),
    freeze: $('freezeButton'),
    capture: $('captureButton'),
    pin: $('pinButton'),
    recall: $('recallButton'),
    forget: $('forgetButton')
  }

  const board = $('camera')
  initPhysicalCamera({
    workshop: $('workshop'),
    rig: $('cameraRig'),
    width: DESIGN_WIDTH
  })
  const controlHud = $('hudControl')
  const controlFill = $('hudControlFill')
  const meter = $('memoryMeter')
  const meterCells = Array.from({ length: 16 }, () => {
    const cell = document.createElement('i')
    meter.appendChild(cell)
    return cell
  })
  // A press also animates when the action is triggered by a keyboard shortcut.
  const physicalButtons = board.querySelectorAll(
    '.Key, .Round, .Wheel__play, .Shutter, .HotShoe'
  )
  physicalButtons.forEach((button) => {
    let timer
    button.addEventListener('click', () => {
      button.classList.add('is-pressed')
      clearTimeout(timer)
      timer = setTimeout(() => button.classList.remove('is-pressed'), 150)
    })
  })

  // ───────── audio start (needs a click) ─────────
  async function ensureRunning() {
    if (audio) {
      if (Tone.getContext().state !== 'running') await Tone.start()
      return
    }
    if (loading) return loading
    document.body.classList.add('is-loading')
    loading = (async () => {
      // Give the scheduler more headroom against main-thread UI work. Use the
      // existing context (no new audio graph, no sample-rate or pitch changes).
      const context = Tone.getContext()
      context.lookAhead = 0.18
      context.updateInterval = 0.04
      await Tone.start()
      audio = await createAudio()
      stage.loaded = true
      audio.apply(deriveSound(state))
      sequencer = createSequencer({
        getAudio: () => audio,
        memory,
        stage,
        state,
        actions,
        conductor,
        log,
        onFinish: () => reset(true),
        onTiming: recordTiming
      })
      document.body.classList.remove('is-idle')
      messageUntil = 0
    })()
    try {
      await loading
    } catch (error) {
      audio = null
      stage.loaded = false
      log('AUDIO', 'could not start — try Play again')
      console.error(error)
      throw error
    } finally {
      loading = null
      document.body.classList.remove('is-loading')
    }
  }

  async function selectChapter(index) {
    const token = generation
    try {
      await ensureRunning()
      if (token !== generation) return
      if (sequencer.ending) reset(false)
      conductor.select(index)
      if (stage.auto) displayTime = CHAPTERS[index].start * BAR_SECONDS
      lastBar = -1
      photo.render(performance.now(), stage.playing, true)
    } catch (error) {
      log('AUDIO', 'chapter unavailable · try again')
      console.error(error)
    }
  }

  async function togglePlay() {
    if (playPending) return
    playPending = true
    const token = generation
    try {
      await ensureRunning()
      if (token !== generation) return
      if (sequencer.ending) {
        reset(false)
        return
      }
      if (stage.playing) {
        sequencer.pause()
        messageUntil = 0
      } else {
        if (freshRoll) {
          roll.clear()
          freshRoll = false
          lastBar = -1
        }
        sequencer.start()
        messageUntil = 0
      }
    } finally {
      playPending = false
    }
  }

  function reset(finished = false) {
    generation++
    Object.keys(PARAMS).forEach(cancelGlide)
    sequencer?.reset()
    conductor.reset()
    audio?.silence()
    audio?.fadeIn()
    resetParams()
    applyQueue.flushNow()
    loadTheme(memory, THEMES.tender.steps)
    stage.theme = 'tender'
    stage.seed = 0
    memory.trace.fill(0)
    memory.dissolve = 0
    memory.dissolveRate = 0
    Object.assign(stage, {
      reread: false,
      frozen: false,
      capture: false,
      dissolving: false,
      finished: false
    })
    stage.pending.recall = false
    stage.hits.imprint.fill(0)
    stage.hits.recon.fill(0)
    stage.shock = stage.dip = 0
    stage.chordNotes = []
    stage.stepAt = 0
    controlUntil = 0
    displayTime = 0
    freshRoll = true
    lastBar = -1
    if (!finished) log('RESET', 'back to the beginning · film preserved')
    run(recorder.stop)()
    if (finished) log('END', 'take saved below in Memory reel')
    roll.refresh()
  }

  const recorder = createRecorder({
    ensureRunning,
    getAudio: () => audio,
    log,
    link: $('lastRecording')
  })
  const run =
    (fn) =>
    (...args) => {
      const report = (error) => {
        log('AUDIO', 'operation unavailable · try again')
        console.error(error)
      }
      try {
        return Promise.resolve(fn(...args)).catch(report)
      } catch (error) {
        report(error)
      }
    }
  $('recButton').addEventListener(
    'click',
    run(() => recorder.toggle())
  )
  $('stopButton').addEventListener('click', () => reset(false))
  buttons.play.addEventListener('click', run(togglePlay))

  // ───────── buttons ─────────
  $('rerollButton').addEventListener('click', () => actions.reroll())
  $('flashButton').addEventListener(
    'click',
    run(async () => {
      const token = generation
      await ensureRunning()
      if (token !== generation) return
      // Expose the emulsion before the brief white-out, without changing the accent.
      if (sequencer.ending) return
      if (freshRoll) {
        roll.clear()
        freshRoll = false
      }
      roll.add(describePhotograph(memory), true)
      actions.flash()
      log('FLASH', 'exposure saved to the reel')
    })
  )
  buttons.recall.addEventListener('click', () => actions.recall())
  buttons.forget.addEventListener('click', () => actions.forgetNow())
  buttons.dissolve.addEventListener('click', () =>
    actions.dissolve(stage.dissolving ? 0 : 0.125)
  )
  buttons.reread.addEventListener('click', () => actions.reread(!stage.reread))
  buttons.freeze.addEventListener(
    'click',
    run(async () => {
      const token = generation
      await ensureRunning()
      if (token !== generation) return
      if (!stage.frozen && !stage.chordNotes.length) {
        log('FREEZE', 'play a chord first')
        return
      }
      actions.freeze(!stage.frozen)
    })
  )
  buttons.pin.addEventListener('click', () => actions.toggleFixAll())
  buttons.capture.addEventListener('click', () =>
    actions.setCapture(!stage.capture)
  )

  // the arrow keys turn the exposure (left, right) and aperture (up, down) dials
  const nudgePad = (dx, dy) => {
    setParam('color', state.color + dx)
    setParam('tension', state.tension + dy)
  }
  const drawKeys = initKeyboard({
    actions: playable,
    conductor,
    selectChapter,
    togglePlay,
    reset: () => reset(false),
    buttons,
    nudgePad,
    chapterCount: CHAPTERS.length
  })

  // ───────── parameters → sound and screen ─────────
  const dirtyParams = new Set()
  onParam((id, value, source) => {
    dirtyParams.add(id)
    if (source === 'user') {
      setText($('hudControlName'), PARAMS[id].label.toUpperCase())
      setText($('hudControlValue'), Math.round(value * 100) + '%')
      controlFill.style.setProperty('--value', value)
      controlUntil = performance.now() + 1100
    }
    if (audio) applyQueue.request()
  })
  camera.renderAll()

  // ───────── screen loop ─────────
  let displayTime = 0
  let lastBar = -1
  let lastNow = 0
  let lastUi = 0
  let pressure = 0
  let autoLite = false
  let lite = false
  let qualityPlaying = null
  function setQuality() {
    qualityPlaying = stage.playing
    if (!stage.playing) {
      pressure = 0
      autoLite = false
    }
    lite = stage.playing
    photo.setLite(lite)
    lastUi = 0
    document.body.classList.toggle('is-lite', lite)
    $('startScore').setAttribute('aria-pressed', String(stage.playing))
    $('startScore').setAttribute(
      'aria-label',
      stage.playing ? 'Pause score' : 'Play score'
    )
    roll.refresh()
  }
  function frame(now) {
    requestAnimationFrame(frame)
    if (lastNow && stage.playing && !document.hidden) {
      const gap = now - lastNow
      if (gap > 70) {
        pressure += 3
        diagnostics.slowFrames++
      } else if (gap > 34) pressure++
      else pressure = Math.max(0, pressure - 0.16)
      // Reduce the UI refresh rate only under sustained pressure.
      if (!autoLite && pressure >= 12) autoLite = true
    }
    lastNow = now
    if (qualityPlaying !== stage.playing) setQuality()
    // Decouple painting from the sound clock. Updating HTML and drawing two
    // canvases at display refresh rate is unnecessary during a performance.
    const uiInterval = autoLite && stage.playing ? 82 : lite ? 55 : 60
    if (now - lastUi < uiInterval) return
    const dt = lastUi ? Math.min(1000, now - lastUi) : 16
    lastUi = now
    if (document.hidden) return
    if (dirtyParams.size) {
      camera.renderParams(dirtyParams)
      dirtyParams.clear()
    }
    photo.render(now, stage.playing)
    // Visual transients only; do not change any scheduled note or audio parameter.
    stage.shock *= Math.exp(-dt / 180)
    stage.dip *= Math.exp(-dt / 500)
    stage.hits.imprint.forEach(
      (v, i) => (stage.hits.imprint[i] = v * Math.exp(-dt / 140))
    )
    stage.hits.recon.forEach(
      (v, i) => (stage.hits.recon[i] = v * Math.exp(-dt / 140))
    )
    $('flashButton').classList.toggle('is-active', stage.shock > 0.2)
    camera.draw(memory)
    lcd.draw()

    // one frame of the film roll for every bar that is played
    if (
      stage.playing &&
      stage.step >= 6 &&
      !stage.finished &&
      stage.bar !== lastBar
    ) {
      lastBar = stage.bar
      roll.add(describePhotograph(memory))
    }

    // Interpolate from the last audible step. Scheduling runs ahead of the sound.
    if (stage.playing && stage.step >= 0) {
      const elapsed = Math.max(0, (now - stage.stepAt) / 1000)
      displayTime =
        stage.bar * BAR_SECONDS +
        stage.step * STEP_SECONDS +
        Math.min(STEP_SECONDS, elapsed)
    }
    const seconds = stage.finished ? TOTAL_SECONDS : displayTime
    const clock = formatClock(seconds)
    setText($('hudClock'), clock)
    setText($('elapsed'), clock)
    setText($('duration'), stage.auto ? formatClock(TOTAL_SECONDS) : 'Manual')
    timeline(stage.chapter, seconds)
    setText(
      $('hudFrame'),
      `${photo.frameLabel()} · BAR ${String(stage.bar + 1).padStart(2, '0')}`
    )
    const exposure = describePhotograph(memory)
    setText($('sharpCount'), String(exposure.sharp).padStart(2, '0'))
    setText($('fadingCount'), String(exposure.fading).padStart(2, '0'))
    setText($('lostCount'), String(exposure.lost).padStart(2, '0'))
    board.classList.toggle('is-capturing', stage.capture)
    const mode = drawKeys(memory)
    const harmony = stage.playing || stage.step >= 0 ? stage.chord : 'A'
    setText($('hudWord'), harmony + ' · ' + mode)
    setText($('chapterName'), CHAPTERS[stage.chapter].name)
    const sounding = exposure.sharp + exposure.fading
    setText($('memoryStats'), sounding + (sounding === 1 ? ' note' : ' notes'))
    setText(
      $('transportStatus'),
      stage.playing ? 'EXPOSING' : stage.loaded ? 'READY' : 'STANDBY'
    )
    setText($('cameraMode'), (stage.auto ? 'A' : 'M') + ' / ' + emotionWord())
    board.classList.toggle('is-playing', stage.playing)
    controlHud.classList.toggle('is-visible', now < controlUntil)
    memory.steps.forEach((cell, i) => {
      const el = meterCells[i]
      el.classList.toggle('is-note', cell.deg !== null)
      el.classList.toggle(
        'is-lost',
        describeExposure(cell, memory.origin[i]).kind === 'lost'
      )
      el.classList.toggle('is-fixed', cell.fixed)
      el.classList.toggle('is-now', stage.playing && stage.step === i)
    })
    setText($('hudCaption'), STORY[stage.chapter].caption)
    const text = now < messageUntil ? message : ''
    setText(messageEl, text)
    messageEl.classList.toggle('is-visible', Boolean(text))
    const recording = recorder.active
    if ($('recButton').disabled !== recorder.saving) {
      $('recButton').disabled = recorder.saving
      $('recButton').setAttribute('aria-busy', String(recorder.saving))
    }
    if ($('recButton').getAttribute('aria-pressed') !== String(recording)) {
      $('recButton').setAttribute('aria-pressed', String(recording))
      $('recButton').setAttribute(
        'aria-label',
        recording ? 'Finish and save WAV' : 'Record WAV'
      )
    }
    $('recDot').classList.toggle('is-on', recording)
    $('recButton').classList.toggle('is-active', recording)
    $('finderLight').classList.toggle('is-on', stage.capture)

    buttons.dissolve.classList.toggle('is-active', stage.dissolving)
    buttons.reread.classList.toggle('is-active', stage.reread)
    buttons.freeze.classList.toggle('is-active', stage.frozen)
    buttons.capture.classList.toggle('is-active', stage.capture)
    buttons.recall.classList.toggle('is-pending', stage.pending.recall)
    buttons.play.classList.toggle('is-playing', stage.playing)
    for (const [key, value] of Object.entries({
      dissolve: stage.dissolving,
      reread: stage.reread,
      freeze: stage.frozen,
      capture: stage.capture,
      play: stage.playing
    })) {
      const v = String(value)
      if (buttons[key].getAttribute('aria-pressed') !== v)
        buttons[key].setAttribute('aria-pressed', v)
    }
    const allPinned =
      memory.steps.every((c) => c.deg === null || c.fixed) &&
      countNotes(memory) > 0
    setText(
      buttons.pin.querySelector('.Op__name'),
      allPinned ? 'Release' : 'Pin all'
    )
    buttons.pin.classList.toggle('is-active', allPinned)
    if (buttons.pin.getAttribute('aria-pressed') !== String(allPinned))
      buttons.pin.setAttribute('aria-pressed', String(allPinned))
  }
  setQuality()
  requestAnimationFrame(frame)

  window.recall = {
    state,
    stage,
    memory,
    actions,
    conductor,
    roll,
    diagnostics,
    get sequencer() {
      return sequencer
    },
    get audio() {
      return audio
    }
  }
}
