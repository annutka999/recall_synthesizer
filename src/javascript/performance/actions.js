// Everything the performer (or the score) can DO to the memory. Buttons, keys, the plate and
// the score all call these functions, so there is exactly one implementation of each gesture.

import * as Tone from 'tone'

import {
  advanceDissolve, clearNote, countGhosts, countNotes, fixSteps, forgetNow, loadTheme,
  recall, setAllFixed, setNote, startDissolve, toggleFix,
} from '../music/memory.js'
import { THEMES, generateTheme } from '../music/themes.js'
import { IMPRINT_BASE, STEPS, STEP_SECONDS, degreeToMidi, midiToLabel, modeFromColor } from '../music/theory.js'
import { mod } from '../utils.js'

export function createActions({ memory, getAudio, stage, state, log }) {
  const transport = () => Tone.getTransport()
  const isRunning = () => stage.loaded && transport().state === 'started'
  const audio = () => (stage.loaded ? getAudio() : null)

  const audition = (deg) => {
    const sound = audio()
    if (!sound) return
    const scale = isRunning() ? stage.scale : modeFromColor(state.color).scale
    sound.playImprint(degreeToMidi(deg, scale, IMPRINT_BASE), Tone.now(), 0.7, STEP_SECONDS * 2)
  }

  const actions = {
    // ── writing memories ──
    loadTheme(name) {
      loadTheme(memory, THEMES[name].steps)
      stage.seed = 0
      stage.theme = name
      log('MEMORY', `${THEMES[name].label} written`)
    },
    reroll() {
      const seed = 1000 + Math.floor(Math.random() * 9000)
      loadTheme(memory, generateTheme(seed))
      stage.seed = seed
      stage.theme = 'generated'
      log('MEMORY', `new memory · seed ${seed}`)
    },
    editStep(step, deg) {
      setNote(memory, step, deg)
      audition(deg)
    },
    clearStep(step) {
      clearNote(memory, step)
    },
    toggleFixStep(step) {
      const fixed = toggleFix(memory, step)
      log(fixed ? 'PINNED' : 'RELEASED', `step ${String(step + 1).padStart(2, '0')}`)
    },
    fix(list) {
      fixSteps(memory, list)
      log('PINNED', `steps ${list.map((i) => String(i + 1).padStart(2, '0')).join(', ')} will stay`)
    },
    toggleFixAll() {
      const allFixed = memory.steps.every((cell) => cell.deg === null || cell.fixed)
      setAllFixed(memory, !allFixed)
      log(allFixed ? 'RELEASED' : 'PINNED', allFixed ? 'nothing is held' : 'everything is held')
    },

    // ── playing the first imprint with the keyboard ──
    playLive(deg) {
      audition(deg)
      if (!stage.capture || !isRunning()) return
      const step = mod(Math.round((transport().ticks % 768) / 48), STEPS)
      setNote(memory, step, deg)
      log('CAPTURED', `${midiToLabel(degreeToMidi(deg, stage.scale, IMPRINT_BASE))} → step ${String(step + 1).padStart(2, '0')}`)
    },
    setCapture(on) {
      stage.capture = on
      log('CAPTURE', on ? 'keys write into the memory' : 'keys only play')
    },

    // ── forgetting and remembering ──
    // recall rises as a swell and lands on the next bar line
    recall() {
      const sound = audio()
      if (!isRunning() || !sound) {
        this.applyRecall(Tone.now())
        return
      }
      if (stage.pending.recall) return
      stage.pending.recall = true
      const now = Tone.now()
      const remaining = transport().nextSubdivision('1m') - now
      sound.riser(now, Math.max(0.3, remaining))
      log('RECALL', 'rising…')
    },
    applyRecall(time) {
      stage.pending.recall = false
      const returned = recall(memory)
      audio()?.impact(time, 0.9)
      Tone.getDraw().schedule(() => (stage.shock = 1), time)
      log('RECALL', returned > 0 ? `${returned} fragments came back` : 'nothing was lost yet')
    },
    // the flash: one bright accent, a short crackle and a white frame
    flash() {
      const sound = audio()
      if (sound) {
        sound.impact(Tone.now() + 0.01, 0.7)
        for (let i = 0; i < 3; i++) sound.crackle(Tone.now() + 0.03 + i * 0.04, Math.random() * 2 - 1)
      }
      stage.shock = 1
      log('FLASH', 'a bright instant')
    },
    forgetNow() {
      const erased = forgetNow(memory)
      const sound = audio()
      if (sound) {
        sound.dip(Tone.now())
        for (let i = 0; i < 6; i++) sound.crackle(Tone.now() + i * 0.05, Math.random() * 2 - 1)
      }
      stage.dip = 1
      log('FORGOTTEN', erased > 0 ? `${erased} notes slipped away` : 'nothing left to forget')
    },
    dissolve(rate) {
      startDissolve(memory, rate)
      stage.dissolving = rate > 0
      log('DISSOLVE', rate > 0 ? 'the melody starts to leave' : 'dissolving stopped')
    },
    advanceDissolve() {
      advanceDissolve(memory)
    },

    // ── reading and holding ──
    reread(on) {
      stage.reread = on
      log('REREAD', on ? 'RECONSTRUCTION reads backwards' : 'RECONSTRUCTION reads forwards')
    },
    freeze(on) {
      const sound = audio()
      if (!sound) return
      stage.frozen = on
      if (on) sound.hold(stage.chordNotes)
      else sound.release()
      log('FREEZE', on ? `${stage.chord} is held` : 'the chord moves again')
    },
    describe() {
      return `${countNotes(memory)} notes · ${countGhosts(memory)} ghosts`
    },
  }
  return actions
}
