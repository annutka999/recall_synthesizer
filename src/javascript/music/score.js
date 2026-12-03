// The four-minute score: six chapters, 80 bars at 80 BPM = 4:00.
// `to` lists only what changes by the end of a chapter; everything else is inherited.
// Events fire at the start of a bar inside the chapter ('forget' is a sudden blow: it is what
// gives the next 'recall' something to bring back). 'recall' is announced one bar ahead
// so the swell can rise before the memory returns.

import { PARAMS } from '../performance/state.js'
import { ease } from '../performance/easing.js'
import { lerp } from '../utils.js'
import { BAR_SECONDS } from './theory.js'

const CHAPTER_DEFINITIONS = [
  {
    id: 'I',
    name: 'IMPRINT',
    bars: 12,
    ease: 'in',
    caption: 'it was warm, and you were there',
    cue: 'Play the theme alone. Let RESIDUE grow in under it.',
    progression: [0, 5, 3, 4],
    to: { lvlResidue: 0.42, layers: 0.3, depth: 0.5, dust: 0.07 },
    events: [{ bar: 0, act: 'theme', arg: 'tender' }],
  },
  {
    id: 'II',
    name: 'CLARITY',
    bars: 12,
    ease: 'inOut',
    caption: 'the edges are still sharp',
    cue: 'RECONSTRUCTION wakes up: the theme is read again, quietly.',
    progression: [0, 5, 3, 4],
    to: {
      color: 0.78, tension: 0.2, distance: 0.26, drift: 0.1, dust: 0.12,
      lvlRecon: 0.45, density: 0.32, grit: 0.15, shiver: 0.2, lvlImprint: 0.78,
      lvlResidue: 0.5, layers: 0.5, depth: 0.55, echo: 0.35, blur: 0.3,
    },
    events: [],
  },
  {
    id: 'III',
    name: 'RETURN',
    bars: 16,
    ease: 'inOut',
    caption: 'it comes back when you are not ready',
    cue: 'Pin two notes (shift-click). Everything else starts to be forgotten.',
    progression: [5, 3, 0, 4],
    to: {
      color: 0.42, tension: 0.62, distance: 0.42, fade: 0.24, drift: 0.3, dust: 0.22,
      lvlRecon: 0.68, density: 0.5, grit: 0.35, shiver: 0.4, lvlImprint: 0.72,
      lvlResidue: 0.62, layers: 0.65, depth: 0.65, echo: 0.42, lvlGrain: 0.3, touch: 0.6,
    },
    events: [
      { bar: 1, act: 'fix', arg: [0, 8] },
      { bar: 9, act: 'forget' },
      { bar: 14, act: 'recall' },
    ],
  },
  {
    id: 'IV',
    name: 'INTRUSION',
    bars: 12,
    ease: 'out',
    caption: 'too loud to look away',
    cue: 'Maximum tension. RECALL twice: the forgotten notes return with force.',
    progression: [0, 6, 5, 4],
    to: {
      color: 0.08, tension: 1, distance: 0.55, fade: 0.38, drift: 0.5, dust: 0.38,
      lvlRecon: 0.88, density: 0.85, grit: 0.75, shiver: 0.7, lvlImprint: 0.6,
      lvlResidue: 0.72, layers: 0.9, depth: 0.8, echo: 0.5, lvlGrain: 0.45, touch: 0.8, sub: 0.55,
    },
    events: [
      { bar: 0, act: 'reread', arg: true },
      { bar: 2, act: 'forget' },
      { bar: 5, act: 'recall' },
      { bar: 7, act: 'forget' },
      { bar: 9, act: 'recall' },
    ],
  },
  {
    id: 'V',
    name: 'RESIDUE',
    bars: 16,
    ease: 'inOut',
    caption: 'the details go first. the feeling stays',
    cue: 'DISSOLVE. The melody leaves; what it left behind is now the harmony.',
    progression: [3, 5, 0, 4],
    to: {
      color: 0.5, tension: 0.15, distance: 0.38, fade: 0.5, drift: 0.15, dust: 0.5,
      lvlRecon: 0.12, density: 0.22, grit: 0.2, shiver: 0.2, lvlImprint: 0.45,
      lvlResidue: 0.95, layers: 1, depth: 0.9, echo: 0.6, lvlGrain: 0.32, touch: 0.4, sub: 0.6,
    },
    events: [
      { bar: 0, act: 'reread', arg: false },
      { bar: 0, act: 'dissolve', arg: 0.125 },
    ],
  },
  {
    id: 'VI',
    name: 'WHAT REMAINS',
    bars: 12,
    ease: 'out',
    caption: 'what remains is who you became',
    cue: 'The first theme returns, but the light has changed.',
    progression: [0, 5, 3, 4],
    to: {
      color: 0.86, tension: 0.02, distance: 0.3, fade: 0, drift: 0, dust: 0.2,
      lvlRecon: 0, density: 0.1, grit: 0.05, shiver: 0.05, lvlImprint: 0.72,
      lvlResidue: 0.85, layers: 0.75, depth: 0.85, echo: 0.35, lvlGrain: 0.18, touch: 0.5, blur: 0.3, sub: 0.4,
    },
    events: [
      { bar: 0, act: 'dissolve', arg: false },
      { bar: 4, act: 'recall' },
      { bar: 9, act: 'dissolve', arg: 0.3 },
    ],
  },
]

// resolve start bars, start values and end values for every chapter
let start = 0
let previous = Object.fromEntries(Object.entries(PARAMS).map(([id, p]) => [id, p.value]))

export const CHAPTERS = CHAPTER_DEFINITIONS.map((chapter) => {
  const resolved = {
    ...chapter,
    start,
    end: start + chapter.bars,
    from: previous,
    final: { ...previous, ...chapter.to },
  }
  start += chapter.bars
  previous = resolved.final
  return resolved
})

export const TOTAL_BARS = start
export const TOTAL_SECONDS = TOTAL_BARS * BAR_SECONDS

export const chapterAt = (bar) =>
  Math.min(CHAPTERS.length - 1, CHAPTERS.findIndex((chapter) => bar < chapter.end) >>> 0)

// the planned value of a parameter at a (fractional) bar: used by the automation and by the score drawing
export function plannedValue(id, bar) {
  const index = bar >= TOTAL_BARS ? CHAPTERS.length - 1 : chapterAt(bar)
  const chapter = CHAPTERS[index]
  const progress = Math.min(1, Math.max(0, (bar - chapter.start) / chapter.bars))
  return lerp(chapter.from[id], chapter.final[id], ease(chapter.ease, progress))
}
