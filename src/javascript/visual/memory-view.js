// A read-only interpretation of the musical memory for the camera's display.
// A rest is silence by design; a missing original note or a ghost is loss.
export function describeExposure(cell, original) {
  if (cell.deg === null) {
    if (cell.ghost !== null || original != null)
      return { kind: 'lost', clarity: 0, trace: 1 }
    return { kind: 'rest', clarity: 1, trace: 0 }
  }
  const clarity = cell.fixed ? 1 : Math.max(0, Math.min(1, cell.strength))
  return {
    kind: clarity >= 0.75 ? 'sharp' : 'fading',
    clarity,
    trace: cell.ghost !== null ? 1 : 0
  }
}

export function describePhotograph(memory) {
  const summary = { sharp: 0, fading: 0, lost: 0, rest: 0, pinned: 0 }
  memory.steps.forEach((cell, i) => {
    summary[describeExposure(cell, memory.origin[i]).kind]++
    if (cell.fixed && cell.deg !== null) summary.pinned++
  })
  return summary
}
