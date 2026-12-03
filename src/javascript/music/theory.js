// Music theory of RECALL: tempo, modes, chords, rhythm. Pure functions, no Tone.


import { mod } from '../utils.js'

export const BPM = 80
export const STEPS = 16 // sixteenth notes in one bar
export const STEP_SECONDS = 60 / BPM / 4
export const BAR_SECONDS = STEP_SECONDS * STEPS

export const PAD_BASE = 57 // A3: harmony is built from here
export const IMPRINT_BASE = 69 // A4: scale degree 0 of the melody
export const DEG_MIN = -2 // lowest row of the memory plate
export const DEG_MAX = 7 // highest row

// The same melody, lit differently. COLOR picks the mode: dark -> bright.
export const MODES = [
  { name: 'phrygian', scale: [0, 1, 3, 5, 7, 8, 10] },
  { name: 'aeolian', scale: [0, 2, 3, 5, 7, 8, 10] },
  { name: 'dorian', scale: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'ionian', scale: [0, 2, 4, 5, 7, 9, 11] },
  { name: 'lydian', scale: [0, 2, 4, 6, 7, 9, 11] },
]

export const modeFromColor = (color) =>
  MODES[Math.min(MODES.length - 1, Math.floor(color * MODES.length))]

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12)
export const midiToName = (midi) => NOTE_NAMES[mod(midi, 12)]
export const midiToLabel = (midi) => `${midiToName(midi)}${Math.floor(midi / 12) - 1}`

// scale degree (can be negative or above 6) -> midi note
export function degreeToMidi(degree, scale, base) {
  return base + scale[mod(degree, 7)] + 12 * Math.floor(degree / 7)
}

// Harmony: one chord per bar, stacked in thirds from the root degree.
// layers 0..1 decides how rich it is: fifth -> triad -> seventh -> ninth.
export function buildChord(rootDegree, scale, layers) {
  const stack = [0, 4]
  if (layers >= 0.15) stack.splice(1, 0, 2)
  if (layers >= 0.4) stack.push(6)
  if (layers >= 0.65) stack.push(8)
  const notes = stack.map((offset) => degreeToMidi(rootDegree + offset, scale, PAD_BASE))
  notes[0] = degreeToMidi(rootDegree - 7, scale, PAD_BASE) // the root sits an octave lower
  if (layers >= 0.5) notes.push(notes[0] + 24)
  return notes
}

export function chordLabel(rootDegree, scale, layers) {
  const root = degreeToMidi(rootDegree, scale, PAD_BASE)
  const third = degreeToMidi(rootDegree + 2, scale, PAD_BASE) - root
  const fifth = degreeToMidi(rootDegree + 4, scale, PAD_BASE) - root
  const seventh = degreeToMidi(rootDegree + 6, scale, PAD_BASE) - root
  const quality = (third === 3 ? 'm' : '') + (fifth === 6 ? '°' : '')
  let extension = ''
  if (layers >= 0.65) extension = seventh === 11 ? 'maj9' : '9'
  else if (layers >= 0.4) extension = seventh === 11 ? 'maj7' : '7'
  return `${midiToName(root)}${quality}${extension}`
}

// Euclidean rhythm: k hits spread as evenly as possible over n steps, rotated.
export function euclid(hits, steps = STEPS, rotation = 0) {
  return Array.from({ length: steps }, (_, i) => {
    const j = mod(i + rotation, steps)
    return (j * hits) % steps < hits
  })
}
