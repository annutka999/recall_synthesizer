// Small pure helpers shared by every module. No DOM, no Tone.


export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const mod = (n, m) => ((n % m) + m) % m
export const pick = (list, rng = Math.random) => list[Math.floor(rng() * list.length)]
export const $ = (id) => document.getElementById(id)

// fader curve: 0..1 -> dB. Below 2% the channel is silent.
export const lvlToDb = (v) => (v < 0.02 ? -80 : -48 + 48 * Math.pow(v, 0.6))

export const formatClock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

// seeded random: the same seed always gives the same theme
export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
