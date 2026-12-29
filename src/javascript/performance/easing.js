// Easing curves: every transition in RECALL (chapters, glides, key nudges) uses one of them.

export const EASINGS = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  expo: (t) =>
    t === 0 || t === 1
      ? t
      : t < 0.5
        ? Math.pow(2, 20 * t - 10) / 2
        : (2 - Math.pow(2, -20 * t + 10)) / 2,
  stairs: (t) => Math.floor(t * 6) / 6 // the change arrives in six jumps
}

export const EASING_NAMES = Object.keys(EASINGS)

export const ease = (name, t) =>
  (EASINGS[name] ?? EASINGS.inOut)(Math.min(1, Math.max(0, t)))
