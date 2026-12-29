// The clock. Every sixteenth note it reads the memory and plays the three voices;
// every bar it lets the memory change (fade, drift), moves the harmony and asks the conductor
// what the score wants. Visual state is written through Draw so it lands when the sound does.

import * as Tone from 'tone'

import { forget, smear, strongestTraces, traceTotal } from '../music/memory.js'
import { CHAPTERS, TOTAL_BARS } from '../music/score.js'
import {
  BAR_SECONDS,
  BPM,
  IMPRINT_BASE,
  PAD_BASE,
  STEPS,
  STEP_SECONDS,
  buildChord,
  chordLabel,
  degreeToMidi,
  euclid,
  modeFromColor
} from '../music/theory.js'
import { clamp, lerp, mod, pick } from '../utils.js'

const HEARTBEAT_STEPS = [0, 3, 8, 11] // lub-dub, lub-dub

export function createSequencer({
  getAudio,
  memory,
  stage,
  state,
  actions,
  conductor,
  log,
  onFinish,
  onTiming = () => {}
}) {
  const transport = Tone.getTransport()
  let epoch = 0
  let finishTimer = null
  const later = (time, fn) => {
    const token = epoch
    Tone.getDraw().schedule(() => {
      if (token === epoch) fn()
    }, time)
  }
  let stepCount = 0
  let scheduled = false
  let ended = false
  let subStarted = false

  // ───────── every bar ─────────
  function onBar(time, bar) {
    const audio = getAudio()
    if (stage.pending.recall) actions.applyRecall(time)
    conductor.onBar(bar)

    // the memory changes by itself
    const forgetting = Math.max(state.fade, memory.dissolve)
    if (bar > 0 && forgetting > 0) {
      const erased = forget(memory, forgetting)
      if (erased > 0)
        later(time, () =>
          log(
            'FORGOTTEN',
            `${erased} ${erased === 1 ? 'note' : 'notes'} → residue`
          )
        )
    }
    if (bar > 0 && state.drift > 0) smear(memory, state.drift)
    actions.advanceDissolve()

    // harmony: one chord per bar, coloured by what was forgotten
    const progression = CHAPTERS[stage.chapter].progression
    const rootDegree = progression[bar % progression.length]
    const mode = modeFromColor(state.color)
    stage.scale = mode.scale
    const chord = buildChord(rootDegree, mode.scale, state.layers)
    const traces = strongestTraces(memory, traceTotal(memory) > 4 ? 2 : 1)
      .map((degree) => degreeToMidi(degree + 7, mode.scale, PAD_BASE))
      .filter((midi) => !chord.some((note) => mod(note - midi, 12) === 0))
    const padVelocity = 0.42 + 0.2 * clamp(traceTotal(memory) / 8)
    audio.playChord(
      [...chord, ...traces],
      time,
      BAR_SECONDS * 1.05,
      padVelocity
    )
    // A rehearsal can start in any chapter. setNote alone cannot open
    // the sub envelope when the player has skipped the opening bar.
    if (!subStarted || bar === 0) {
      audio.startSub(chord[0], time)
      subStarted = true
    } else if (!audio.isHolding) audio.setSub(chord[0], time)

    // RECONSTRUCTION: a new euclidean pattern for this bar
    const amount = clamp(state.density * 0.75 + state.tension * 0.45)
    const hits = Math.max(1, Math.round(lerp(1, 12, amount)))
    const pattern = euclid(hits, STEPS, (bar * 5) % STEPS)

    later(time, () => {
      stage.bar = bar
      stage.mode = mode.name
      stage.chord = chordLabel(rootDegree, mode.scale, state.layers)
      stage.chordNotes = chord
      stage.reconPattern = pattern
    })
  }

  // ───────── IMPRINT: the first memory, exactly as written ─────────
  function playImprint(time, step) {
    const cell = memory.steps[step]
    if (cell.deg === null) return
    const accent = step % 8 === 0 ? 1 : step % 4 === 0 ? 0.88 : 0.74
    const velocity =
      (0.3 + 0.7 * cell.strength) *
      accent *
      (cell.force ? 1.3 : 1) *
      (0.7 + state.touch * 0.3)
    cell.force = false
    getAudio().playImprint(
      degreeToMidi(cell.deg, stage.scale, IMPRINT_BASE),
      time,
      velocity,
      STEP_SECONDS * 2
    )
    later(time, () => (stage.hits.imprint[step] = 1))
  }

  // ───────── RECONSTRUCTION: the memory read again, nervously ─────────
  // it reads the theme in a shifted (or reversed) order, insists on what was forgotten,
  // and the higher the tension the more it ratchets, jumps octaves and goes out of tune
  function playReconstruction(time, step, bar) {
    if (state.lvlRecon < 0.03 || !stage.reconPattern[step]) return
    const shift = (bar * 3) % STEPS
    const readAt = mod(
      stage.reread ? STEPS - 1 - step + shift : step + shift,
      STEPS
    )

    let degree = null
    let intrusion = false
    const cell = memory.steps[readAt]
    if (cell.ghost !== null && Math.random() < 0.4 + state.fade * 0.5) {
      degree = cell.ghost
      intrusion = true
    }
    for (let back = 0; degree === null && back < STEPS; back++) {
      degree = memory.steps[mod(readAt - back, STEPS)].deg
    }
    if (degree === null) degree = pick([0, 2, 4])

    const octave =
      state.tension > 0.55 && Math.random() < 0.3 ? pick([-7, 7]) : 0
    const midi = degreeToMidi(degree + octave, stage.scale, IMPRINT_BASE - 12)
    const accent = step % 4 === 0 ? 1.15 : 1
    const velocity =
      (0.3 + 0.5 * clamp(state.tension + state.density * 0.3)) * accent
    const length = lerp(0.2, 0.07, state.tension)
    const cents =
      (Math.random() - 0.5) * 2 * (state.tension * 12 + (intrusion ? 8 : 0))
    const audio = getAudio()

    audio.playReconstruction(midi, time, velocity, length, cents)
    if (state.tension > 0.65 && Math.random() < (state.tension - 0.55) * 0.9) {
      const repeats = Math.random() < 0.5 ? 1 : 2
      for (let k = 1; k <= repeats; k++) {
        audio.playReconstruction(
          midi,
          time + STEP_SECONDS * 0.38 * k,
          velocity * (1 - 0.25 * k),
          Math.min(length * 0.8, STEP_SECONDS * 0.3),
          cents
        )
      }
    }
    later(time, () => (stage.hits.recon[step] = 1))
  }

  // the heartbeat appears above 45% tension
  function playPulse(time, step) {
    const amount = clamp((state.tension - 0.45) * 1.8)
    if (
      amount < 0.02 ||
      state.lvlRecon < 0.05 ||
      !HEARTBEAT_STEPS.includes(step)
    )
      return
    getAudio().playPulse(time, (step % 8 === 0 ? 0.9 : 0.55) * amount)
  }

  function playGrain(time) {
    if (state.lvlGrain < 0.05 || Math.random() > state.dust * 0.35) return
    getAudio().crackle(
      time + Math.random() * STEP_SECONDS,
      Math.random() * 2 - 1
    )
  }

  // ───────── the end of the score ─────────
  function finish(time) {
    ended = true
    getAudio().fadeOut(time + 1, 5)
    later(time, () => {
      stage.finished = true
      log('END', '04:00')
    })
    // Keep the complete six-second fade even when the audio clock and the
    // wall clock diverge. Leave a final second for the recorder to drain.
    const context = Tone.getContext()
    finishTimer = context.setTimeout(
      onFinish,
      Math.max(0, time + 7 - context.currentTime)
    )
  }

  function onStep(time) {
    if (ended || !stage.playing) return
    const leadSeconds = time - Tone.getContext().currentTime
    onTiming({ leadSeconds })
    try {
      playStep(time)
    } catch (error) {
      // one bad note must never stop the clock: the performance goes on
      onTiming({ error: true })
      console.error('RECALL step failed', error)
      stepCount++
    }
  }

  function playStep(time) {
    const step = stepCount % STEPS
    const bar = Math.floor(stepCount / STEPS)
    if (stage.auto && bar >= TOTAL_BARS) return finish(time)

    if (step === 0) onBar(time, bar)
    conductor.onStep(step, bar)
    playImprint(time, step)
    playReconstruction(time, step, bar)
    playPulse(time, step)
    playGrain(time)

    later(time, () => {
      stage.bar = bar
      stage.step = step
      // Anchor the display to Web Audio, even if this paint arrived late.
      stage.stepAt =
        performance.now() + (time - Tone.getContext().currentTime) * 1000
    })
    stepCount++
  }

  return {
    get ending() {
      return ended
    },
    start() {
      if (!scheduled) {
        transport.bpm.value = BPM
        transport.scheduleRepeat(onStep, '16n')
        scheduled = true
      }
      ended = false
      stage.playing = true
      transport.start()
    },
    pause() {
      transport.pause()
      stage.playing = false
    },
    // jump to a bar of the score
    seek(bar) {
      epoch++
      stage.step = -1
      stage.stepAt = 0
      stage.bar = bar
      stepCount = bar * STEPS
    },
    reset() {
      epoch++
      if (finishTimer !== null) Tone.getContext().clearTimeout(finishTimer)
      finishTimer = null
      transport.stop()
      transport.position = 0
      stepCount = 0
      subStarted = false
      ended = false
      stage.playing = false
      stage.finished = false
      stage.step = -1
      stage.bar = 0
    },
    get bar() {
      return Math.floor(stepCount / STEPS)
    },
    get seconds() {
      return stepCount * STEP_SECONDS
    }
  }
}
