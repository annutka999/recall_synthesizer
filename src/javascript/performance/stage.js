// The view-model: what is happening right now, written by the sequencer at the moment
// the sound is audible and read by the screen. No logic here.

import { MODES, STEPS } from '../music/theory.js'

export const stage = {
  loaded: false,
  playing: false,
  finished: false,

  // time
  step: -1, // current sixteenth in the bar (0..15)
  stepAt: 0, // performance.now() of that step, to draw a smooth playhead
  bar: 0,
  chapter: 0,
  barInChapter: 0,

  // harmony of the current bar
  mode: MODES[3].name,
  scale: MODES[3].scale,
  chord: 'A',
  chordNotes: [],

  // performance switches
  seed: 0,
  theme: 'tender', // which memory is written: tender | restless | fragment | generated
  reread: false,
  frozen: false,
  capture: false,
  auto: true,
  dissolving: false,
  pending: { recall: false },

  // what RECONSTRUCTION is about to play in this bar
  reconPattern: Array(STEPS).fill(false),

  // flashes, 1 -> 0, decayed by the drawing code
  hits: { imprint: Array(STEPS).fill(0), recon: Array(STEPS).fill(0) },
  shock: 0, // a recall just happened
  dip: 0, // the memory went under water
}
