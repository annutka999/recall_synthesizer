// Smooth, eased movement of a parameter from where it is to a target.
// Used by keyboard nudges and chapter changes.

import { state, setParam, onParam } from './state.js'
import { ease } from './easing.js'
import { lerp } from '../utils.js'

const jobs = new Map()
let running = false

// A hand on a dial takes priority over an automatic chapter transition.
// Keyboard glides also use 'user', so avoid cancelling our own writes.
let writing = null
onParam((id, value, source) => {
  if (source === 'user' && id !== writing) jobs.delete(id)
})

function tick(now) {
  jobs.forEach((job, id) => {
    const progress = Math.min(1, (now - job.startedAt) / job.ms)
    writing = id
    try {
      setParam(
        id,
        lerp(job.from, job.target, ease(job.curve, progress)),
        job.source
      )
    } finally {
      writing = null
    }
    if (progress >= 1) jobs.delete(id)
  })
  running = jobs.size > 0
  if (running) requestAnimationFrame(tick)
}

// source 'user' means the performer did it (the score lets go of that parameter);
// 'glide' is used when the instrument moves things on its own
export function glideTo(id, target, ms, curve = 'inOut', source = 'user') {
  jobs.set(id, {
    from: state[id],
    target,
    ms,
    curve,
    source,
    startedAt: performance.now()
  })
  if (!running) {
    running = true
    requestAnimationFrame(tick)
  }
}

export const cancelGlide = (id) => jobs.delete(id)
