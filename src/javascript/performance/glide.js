// Smooth, eased movement of a parameter from where it is to a target.
// Used by the arrow keys, by chapter buttons in manual mode and by the XY pad's keyboard nudges.

import { state, setParam } from './state.js'
import { ease } from './easing.js'
import { lerp } from '../utils.js'

const jobs = new Map()
let running = false

function tick(now) {
  jobs.forEach((job, id) => {
    const progress = Math.min(1, (now - job.startedAt) / job.ms)
    setParam(id, lerp(job.from, job.target, ease(job.curve, progress)), job.source)
    if (progress >= 1) jobs.delete(id)
  })
  running = jobs.size > 0
  if (running) requestAnimationFrame(tick)
}

// source 'user' means the performer did it (the score lets go of that parameter);
// 'glide' is used when the instrument moves things on its own
export function glideTo(id, target, ms, curve = 'inOut', source = 'user') {
  jobs.set(id, { from: state[id], target, ms, curve, source, startedAt: performance.now() })
  if (!running) {
    running = true
    requestAnimationFrame(tick)
  }
}

export const cancelGlide = (id) => jobs.delete(id)
