// Scale the photograph and its controls together. CSS reserves the height.
export function initPhysicalCamera({ workshop, rig, width }) {
  function fit() {
    rig.style.transform =
      'scale(' + workshop.getBoundingClientRect().width / width + ')'
  }
  const observer = new ResizeObserver(fit)
  observer.observe(workshop)
  fit()
}
