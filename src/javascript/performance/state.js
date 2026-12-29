// One place for every number the performer can change. All values are 0..1.
// Knobs, the score and the keyboard all write here through setParam;
// the audio engine and the screen listen.

import { clamp } from '../utils.js'

export const PARAMS = {
  // emotion plane
  color: {
    label: 'Color',
    value: 0.95,
    hint: 'Color: the light the memory is seen in. Dark modes (phrygian) to bright (lydian). Changes on the next bar'
  },
  tension: {
    label: 'Tension',
    value: 0,
    hint: 'Tension: density, grit and shiver of RECONSTRUCTION, heartbeat above 45%'
  },
  // global
  distance: {
    label: 'Distance',
    value: 0.14,
    hint: 'Distance: how far away the memory feels. Darker, quieter, more reverb'
  },
  fade: {
    label: 'Fade',
    value: 0,
    hint: 'Fade: how fast notes you have not pinned are forgotten, bar by bar. What is forgotten becomes RESIDUE'
  },
  drift: {
    label: 'Drift',
    value: 0,
    hint: 'Drift: the memory changes itself. Notes slip to neighbour pitches and steps'
  },
  dust: {
    label: 'Dust',
    value: 0.04,
    hint: 'ISO: film grain in the photograph'
  },
  // imprint
  touch: {
    label: 'Touch',
    value: 0.5,
    hint: 'Touch: how hard the first memory is struck. Brightness of the bell'
  },
  blur: {
    label: 'Blur',
    value: 0.2,
    hint: 'Blur: wobble and chorus, the edges of the image soften'
  },
  echo: {
    label: 'Echo',
    value: 0.22,
    hint: 'Echo: ping-pong delay of the melody'
  },
  // reconstruction
  density: {
    label: 'Density',
    value: 0.25,
    hint: 'Density: how many hits the euclidean rhythm of RECONSTRUCTION has in a bar'
  },
  grit: {
    label: 'Grit',
    value: 0.1,
    hint: 'Grit: bit-crusher and distortion. Clarity turns into distortion'
  },
  shiver: {
    label: 'Shiver',
    value: 0.1,
    hint: 'Shiver: tremolo, the inner trembling'
  },
  // residue
  depth: {
    label: 'Depth',
    value: 0.45,
    hint: 'Depth: reverb and darkness of the harmonic layer'
  },
  layers: {
    label: 'Layers',
    value: 0.15,
    hint: 'Layers: chord richness: fifth, triad, seventh, ninth, octaves'
  },
  sub: {
    label: 'Sub',
    value: 0.25,
    hint: 'Sub: the low drone under the chords'
  },
  // channel levels
  lvlImprint: {
    label: 'Imprint',
    value: 0.72,
    hint: 'IMPRINT channel level (left of centre)'
  },
  lvlRecon: {
    label: 'Recon',
    value: 0,
    hint: 'RECONSTRUCTION channel level (right of centre)'
  },
  lvlResidue: {
    label: 'Residue',
    value: 0,
    hint: 'RESIDUE channel level (wide stereo)'
  },
  lvlGrain: {
    label: 'Grain',
    value: 0.22,
    hint: 'GRAIN channel level: low accents'
  }
}

export const state = Object.fromEntries(
  Object.entries(PARAMS).map(([id, p]) => [id, p.value])
)

const listeners = new Set()

export function onParam(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// source: 'user' | 'score' | 'glide' | 'reset' — the score ignores parameters the performer has taken over
export function setParam(id, value, source = 'user') {
  const next = clamp(value)
  if (state[id] === next) return
  state[id] = next
  listeners.forEach((listener) => listener(id, next, source))
}

export function resetParams() {
  Object.keys(PARAMS).forEach((id) => setParam(id, PARAMS[id].value, 'reset'))
}
