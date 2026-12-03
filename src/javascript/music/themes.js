// Memories: sixteen-step themes written as scale degrees (0 = A4), null = silence.

import { mulberry32, pick } from '../utils.js'
import { DEG_MAX, euclid } from './theory.js'

export const THEMES = {
  tender: {
    label: 'Tender',
    steps: [0, null, null, 2, 4, null, 2, null, 4, null, 5, null, 3, null, 2, null],
  },
  restless: {
    label: 'Restless',
    steps: [0, 2, null, 4, null, 5, 4, null, 2, null, 0, -1, null, 0, null, 4],
  },
  fragment: {
    label: 'Fragment',
    steps: [4, null, null, null, null, null, 2, null, null, null, null, null, 0, null, null, null],
  },
}

// A new memory from a seed: a random walk that lands on stable notes on strong beats.
export function generateTheme(seed) {
  const rng = mulberry32(seed)
  const onsets = euclid(5 + Math.floor(rng() * 4), 16, Math.floor(rng() * 4))
  onsets[0] = true
  const stable = [0, 2, 4]
  let degree = pick(stable, rng)
  return onsets.map((on, i) => {
    if (!on) return null
    degree += pick([-2, -1, -1, 1, 1, 2, 3], rng)
    degree = Math.max(-1, Math.min(DEG_MAX - 1, degree))
    if (i % 8 === 0) degree = pick(stable, rng)
    return degree
  })
}
