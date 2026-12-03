// The memory: sixteen steps that can be written, pinned, forgotten, distorted and recalled.
// No sound and no DOM here — only the model. What is forgotten is not deleted: it becomes
// a ghost (can be recalled) and a trace (colours the harmony of RESIDUE).

import { mod, pick } from '../utils.js'
import { DEG_MAX, DEG_MIN, STEPS } from './theory.js'

const blankCell = () => ({ deg: null, strength: 0, fixed: false, ghost: null, flash: 0, force: false })

export function createMemory() {
  return {
    steps: Array.from({ length: STEPS }, blankCell),
    origin: Array(STEPS).fill(null), // the first imprint: recall can restore it
    trace: Array(7).fill(0), // weight of every scale degree that was forgotten
    dissolve: 0, // 0..1, grows while the memory dissolves
    dissolveRate: 0,
  }
}

export function loadTheme(memory, theme) {
  memory.origin = theme.slice()
  memory.steps.forEach((cell, i) => {
    const deg = theme[i] ?? null
    Object.assign(cell, blankCell(), { deg, strength: deg === null ? 0 : 1, flash: deg === null ? 0 : 1 })
  })
}

export function setNote(memory, step, deg) {
  const cell = memory.steps[step]
  cell.deg = Math.min(DEG_MAX, Math.max(DEG_MIN, deg))
  cell.strength = 1
  cell.ghost = null
  cell.flash = 1
}

export function clearNote(memory, step) {
  const cell = memory.steps[step]
  Object.assign(cell, blankCell())
}

export function toggleFix(memory, step) {
  const cell = memory.steps[step]
  if (cell.deg === null) return false
  cell.fixed = !cell.fixed
  cell.flash = 1
  return cell.fixed
}

export function fixSteps(memory, list) {
  list.forEach((i) => memory.steps[i].deg !== null && (memory.steps[i].fixed = true))
}

export function setAllFixed(memory, fixed) {
  memory.steps.forEach((cell) => cell.deg !== null && (cell.fixed = fixed))
}

export const countNotes = (memory) => memory.steps.filter((cell) => cell.deg !== null).length
export const countGhosts = (memory) => memory.steps.filter((cell) => cell.ghost !== null).length
export const countFixed = (memory) => memory.steps.filter((cell) => cell.fixed).length
export const traceTotal = (memory) => memory.trace.reduce((sum, w) => sum + w, 0)

// scale degrees (0..6) sorted by how much was forgotten there
export function strongestTraces(memory, count) {
  return memory.trace
    .map((weight, degree) => ({ weight, degree }))
    .filter((item) => item.weight >= 1)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, count)
    .map((item) => item.degree)
}

// once per bar: notes that are not pinned lose strength; at the bottom they become ghosts
export function forget(memory, amount) {
  let erased = 0
  memory.steps.forEach((cell) => {
    if (cell.deg === null || cell.fixed) return
    cell.strength -= amount * (0.15 + Math.random() * 0.35)
    if (cell.strength < 0.16) {
      memory.trace[mod(cell.deg, 7)] += 1
      cell.ghost = cell.deg
      cell.deg = null
      cell.strength = 0
      cell.flash = 1
      erased++
    }
  })
  memory.trace = memory.trace.map((w) => w * 0.985)
  return erased
}

// the sudden version: one blow takes away about half of the notes that are not pinned
export function forgetNow(memory) {
  const loose = memory.steps.filter((cell) => cell.deg !== null && !cell.fixed)
  loose.forEach((cell) => (cell.strength -= 0.55 + Math.random() * 0.3))
  return forget(memory, 0)
}

// once per bar: unpinned notes slip to a neighbour pitch, sometimes to a neighbour step
export function smear(memory, amount) {
  memory.steps.forEach((cell) => {
    if (cell.deg === null || cell.fixed || Math.random() > amount * 0.5) return
    cell.deg = Math.min(DEG_MAX, Math.max(DEG_MIN, cell.deg + pick([-2, -1, -1, 1, 1, 2])))
    cell.flash = 0.6
  })
  for (let i = 0; i < STEPS; i++) {
    const cell = memory.steps[i]
    const j = mod(i + pick([-1, 1]), STEPS)
    if (cell.deg === null || cell.fixed || memory.steps[j].deg !== null || Math.random() > amount * 0.12) continue
    memory.steps[i] = memory.steps[j]
    memory.steps[j] = cell
    cell.flash = 0.6
    i++ // do not move the same note twice
  }
}

// forgotten notes come back, some an octave higher and louder than before.
// With nothing forgotten, the first imprint is restored where it has been lost.
export function recall(memory) {
  let returned = 0
  memory.steps.forEach((cell, i) => {
    const target = cell.ghost ?? (cell.deg === null ? memory.origin[i] : null)
    if (target === null || target === undefined) return
    cell.deg = Math.min(DEG_MAX, target + (Math.random() < 0.35 ? 7 : 0))
    cell.strength = 1
    cell.ghost = null
    cell.flash = 1
    cell.force = true
    returned++
  })
  memory.steps.forEach((cell) => cell.deg !== null && (cell.strength = 1))
  memory.trace = memory.trace.map((w) => w * 0.7)
  return returned
}

// per-bar dissolve ramp: forgetting speeds up until nothing unpinned is left
export function advanceDissolve(memory) {
  if (memory.dissolveRate > 0) memory.dissolve = Math.min(1, memory.dissolve + memory.dissolveRate)
}

export function startDissolve(memory, rate) {
  memory.dissolveRate = rate
  if (rate === 0) memory.dissolve = 0
}
