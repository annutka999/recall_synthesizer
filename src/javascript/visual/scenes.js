// The same coastal platform, six exposures. Bounds are measured on the original
// 887 x 1774 negative. A small bleed keeps adjacent photographs out of the frame.
import sceneUrl from '../../images/memory-scenes.png'

export const STORY = [
  {
    start: 0,
    end: 340,
    focus: 0.73,
    caption: 'You sat with your back to the tracks.'
  },
  { start: 340, end: 630, focus: 0.51, caption: 'We had two tickets.' },
  {
    start: 630,
    end: 931,
    focus: 0.47,
    caption: 'I found you in the third window.'
  },
  {
    start: 931,
    end: 1201,
    focus: 0.56,
    caption: 'Then the windows ran together.'
  },
  {
    start: 1201,
    end: 1507,
    focus: 0.3,
    caption: 'I watched the two red lights.'
  },
  { start: 1507, end: 1774, focus: 0.76, caption: 'You left your scarf.' }
]
const defaults = STORY.map((frame) => ({ ...frame }))
export let revision = 0
export const title = 'The last day of summer'
const negative = new Image()
negative.src = sceneUrl
export const photographsReady = () =>
  negative.complete && negative.naturalWidth > 0
export const developed = negative.decode().catch(() => false)

// Copy at the target ratio. Crop around the same subject in a thumbnail and a panorama.
export function drawScene(
  ctx,
  index,
  x,
  y,
  w,
  h,
  zoom = 1,
  frame = STORY[index]
) {
  if (!frame || (!frame.local && !photographsReady())) {
    ctx.fillStyle = '#355265'
    ctx.fillRect(x, y, w, h)
    return
  }
  const source = frame.local || negative
  const sw = frame.local ? source.width : source.naturalWidth
  const sh = frame.end - frame.start - 6
  const width = Math.min(sw, (sh * w) / h) / zoom
  const height = (width * h) / w
  const left = Math.max(0, Math.min(sw - width, frame.focus * sw - width / 2))
  ctx.drawImage(
    source,
    left,
    frame.start + 3 + (sh - height) / 2,
    width,
    height,
    x,
    y,
    w,
    h
  )
}

export function imageCanvas(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

// A local replacement is a versioned frame. Old exposures keep their own
// source, so comparison remains accurate after another file is dropped.
async function readFrame(file) {
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type))
    throw Error('Use JPG, PNG or WebP')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const local = imageCanvas(1200, 432)
    const scale = Math.max(
      local.width / image.naturalWidth,
      local.height / image.naturalHeight
    )
    const w = image.naturalWidth * scale
    const h = image.naturalHeight * scale
    const ctx = local.getContext('2d')
    ctx.fillStyle = '#efebe1'
    ctx.fillRect(0, 0, local.width, local.height)
    ctx.drawImage(image, (local.width - w) / 2, (local.height - h) / 2, w, h)
    return { local, start: 0, end: local.height, focus: 0.5, caption: '' }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function initPhotoInput({ stage, log, onChange }) {
  const screen = document.querySelector('.Screen')
  const restore = document.getElementById('restorePhotos')
  let serial = 0
  let highlighted = null
  const targetOf = (event) =>
    event.target.closest?.('.Chapter, .Screen') || null
  const highlight = (target) => {
    if (target === highlighted) return
    highlighted?.classList.remove('is-drop')
    highlighted = target
    target?.classList.add('is-drop')
  }
  function apply(message) {
    revision++
    restore.hidden = !STORY.some((frame) => frame.local)
    onChange()
    log('FILM', message)
  }
  async function place(input, chapter) {
    if (stage.playing) return log('FILM', 'Pause before changing photographs')
    const files = Array.from(input)
    if (files.length !== 1 && files.length !== STORY.length) {
      return log('FILM', 'Drop one photo or a complete series of six')
    }
    files.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true })
    )
    const ticket = ++serial
    const start = files.length === 1 ? chapter : 0
    const next = []
    try {
      for (const file of files) {
        if (ticket !== serial) return
        next.push(await readFrame(file))
      }
      if (ticket !== serial) return
      if (stage.playing) return log('FILM', 'Pause and drop the photos again')
      STORY.splice(start, next.length, ...next)
      apply(
        next.length === 1
          ? 'New photograph for chapter ' + (chapter + 1)
          : 'Six photographs loaded'
      )
    } catch {
      if (ticket === serial)
        log('FILM', 'Could not read the series · Use JPG, PNG or WebP')
    }
  }
  window.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    const target = targetOf(event)
    event.dataTransfer.dropEffect = target ? 'copy' : 'none'
    highlight(target)
  })
  window.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) highlight(null)
  })
  window.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length) return
    event.preventDefault()
    highlight(null)
    const target = targetOf(event)
    if (target)
      place(
        event.dataTransfer.files,
        target === screen ? stage.chapter : Number(target.dataset.chapter)
      )
  })
  window.addEventListener('paste', (event) => {
    if (
      event.clipboardData?.files.length &&
      screen.getBoundingClientRect().bottom > 0
    ) {
      event.preventDefault()
      place(event.clipboardData.files, stage.chapter)
    }
  })
  restore.addEventListener('click', () => {
    if (stage.playing) return log('FILM', 'Pause before changing photographs')
    serial++
    STORY.splice(0, STORY.length, ...defaults)
    apply('Original series restored')
  })
}
