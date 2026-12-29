// Only send a control target to Web Audio when it actually changes.
// A coalescer keeps a drag or a chapter's 19 simultaneous controls from rebuilding
// effect curves hundreds of times. The last exact target is always delivered.
export function createTargetCache() {
  const values = new Map()
  return (key, value, write) => {
    if (values.has(key) && Object.is(values.get(key), value)) return false
    write(value)
    values.set(key, value)
    return true
  }
}
export function createControlQueue({ flush, interval = 40, now = () => performance.now(), schedule = setTimeout, cancel = clearTimeout }) {
  let timer = null
  let last = -Infinity
  function deliver() {
    timer = null
    last = now()
    flush()
  }
  return {
    request() {
      if (timer !== null) return
      const wait = Math.max(0, interval - (now() - last))
      timer = schedule(deliver, wait)
    },
    flushNow() {
      if (timer !== null) cancel(timer)
      deliver()
    },
    cancel() {
      if (timer !== null) cancel(timer)
      timer = null
    },
  }
}
