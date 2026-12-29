// A word for where the emotion plane stands (colour x tension), shown on the camera screen.

import { state } from '../performance/state.js'

const EMOTIONS = [
  // [color, tension, word]
  [0.95, 0.08, 'tenderness'],
  [0.85, 0.3, 'warmth'],
  [0.7, 0.2, 'nostalgia'],
  [0.5, 0.15, 'longing'],
  [0.3, 0.2, 'sorrow'],
  [0.12, 0.15, 'grief'],
  [0.85, 0.7, 'euphoria'],
  [0.6, 0.6, 'anticipation'],
  [0.45, 0.75, 'unease'],
  [0.3, 0.8, 'anxiety'],
  [0.12, 0.9, 'dread'],
  [0.12, 0.55, 'ache'],
  [0.95, 0.95, 'ecstasy'],
  [0.5, 0.95, 'panic'],
  [0.6, 0.35, 'doubt']
]

export const emotionWord = () =>
  EMOTIONS.reduce(
    (best, e) => {
      const d = (e[0] - state.color) ** 2 + (e[1] - state.tension) ** 2
      return d < best.d ? { d, word: e[2] } : best
    },
    { d: Infinity, word: '' }
  ).word
