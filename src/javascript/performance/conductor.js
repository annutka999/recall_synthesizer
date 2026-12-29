// The conductor plays the score. In AUTO it walks through the six chapters and moves the
// parameters along their curves; in MANUAL it only glides to a chapter when asked.
// A parameter the performer touches is "taken": the score leaves it alone until the next chapter.

import { PARAMS, onParam, setParam, state } from './state.js'
import { CHAPTERS, chapterAt } from '../music/score.js'
import { ease } from './easing.js'
import { BAR_SECONDS } from '../music/theory.js'
import { cancelGlide, glideTo } from './glide.js'
import { lerp } from '../utils.js'

const STATE_EVENTS = ['theme', 'fix', 'dissolve', 'reread']

export function createConductor({ stage, actions, log, seek }) {
  const taken = new Set()
  let from = { ...state } // values at the start of the chapter
  let entered = -1
  let manualCurve = 'inOut'
  let resumeAtBar = 0

  onParam((id, value, source) => source === 'user' && taken.add(id))

  const runEvent = (event) => {
    const handlers = {
      theme: () => actions.loadTheme(event.arg),
      fix: () => actions.fix(event.arg),
      recall: () => actions.recall(),
      forget: () => actions.forgetNow(),
      reread: () => actions.reread(event.arg),
      dissolve: () =>
        actions.dissolve(event.arg === true ? 0.125 : event.arg || 0),
      reroll: () => actions.reroll()
    }
    handlers[event.act]?.()
  }

  function enter(index) {
    const chapter = CHAPTERS[index]
    entered = index
    // Keep settings prepared before the first Play. A deliberate chapter
    // selection clears those overrides in select().
    if (stage.step !== -1 || index !== 0) taken.clear()
    from = { ...state }
    stage.chapter = index
    log(`CHAPTER ${chapter.id}`, chapter.name.toLowerCase())
  }

  // a jump skips earlier chapters: replay what they set up (theme, pins, dissolve) without sound effects
  function replay(index) {
    CHAPTERS.slice(0, index + 1).forEach((chapter, i) =>
      chapter.events
        .filter(
          (event) =>
            STATE_EVENTS.includes(event.act) && (i < index || event.bar === 0)
        )
        .forEach(runEvent)
    )
  }

  const conductor = {
    get auto() {
      return stage.auto
    },
    setAuto(on) {
      if (stage.auto === on) return
      Object.keys(PARAMS).forEach(cancelGlide)
      if (on) {
        // A long manual loop may be past the end of the written score.
        const chapter = CHAPTERS[stage.chapter]
        if (stage.bar < chapter.start || stage.bar >= chapter.end) {
          seek(chapter.start)
          stage.barInChapter = 0
        }
        resumeAtBar = 0
      }
      stage.auto = on
      log(
        'SCORE',
        on
          ? 'AUTO: the score plays itself'
          : 'MANUAL: you play, the score waits'
      )
    },
    setCurve(name) {
      manualCurve = name
    },
    get curve() {
      return manualCurve
    },

    // called by the sequencer at the start of every bar
    onBar(bar) {
      if (stage.auto) {
        const index = chapterAt(bar)
        if (index !== entered) enter(index)
        const chapter = CHAPTERS[index]
        stage.barInChapter = bar - chapter.start
        chapter.events.forEach((event) => {
          // Init, reset or replay already loaded the opening theme.
          // Leave edits made on the idle camera intact at the first Play.
          if (bar === 0 && event.act === 'theme') return
          const ahead = event.act === 'recall' ? 1 : 0 // recall is announced one bar early
          if (
            event.bar === stage.barInChapter + ahead &&
            stage.barInChapter + ahead < chapter.bars
          )
            runEvent(event)
        })
      } else {
        if (entered < 0) enter(0)
        else stage.barInChapter += 1
      }
    },

    // called by the sequencer on every sixteenth: moves the parameters along the planned curves
    onStep(step, bar) {
      if (!stage.auto || step % 2 || bar < resumeAtBar || entered < 0) return
      const chapter = CHAPTERS[entered]
      const progress = (bar - chapter.start + step / 16) / chapter.bars
      Object.keys(PARAMS).forEach((id) => {
        if (taken.has(id) || chapter.final[id] === from[id]) return
        setParam(
          id,
          lerp(from[id], chapter.final[id], ease(chapter.ease, progress)),
          'score'
        )
      })
    },

    // the performer chooses a chapter
    select(index) {
      taken.clear()
      const chapter = CHAPTERS[index]
      stage.pending.recall = false
      Object.keys(PARAMS).forEach(cancelGlide)
      if (stage.auto) {
        replay(index)
        seek(chapter.start)
        resumeAtBar = chapter.start + 1
        enter(index)
        from = { ...chapter.from } // the automation continues from where the chapter normally starts
        stage.barInChapter = 0
        Object.keys(PARAMS).forEach((id) =>
          glideTo(id, chapter.from[id], BAR_SECONDS * 1000, 'out', 'glide')
        )
        return
      }
      replay(index)
      enter(index)
      stage.barInChapter = 0
      Object.keys(PARAMS).forEach((id) => {
        if (chapter.final[id] !== state[id])
          glideTo(
            id,
            chapter.final[id],
            BAR_SECONDS * 4000,
            manualCurve,
            'glide'
          )
      })
    },

    reset() {
      entered = -1
      resumeAtBar = 0
      taken.clear()
      from = { ...state }
      stage.chapter = 0
      stage.barInChapter = 0
    }
  }
  return conductor
}
