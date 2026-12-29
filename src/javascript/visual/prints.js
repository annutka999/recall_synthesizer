// All processing on this page reads from the performance. Nothing in the
// archive calls the transport, changes the note model or consumes its random stream.
import { BAR_SECONDS } from '../music/theory.js'
import { CHAPTERS } from '../music/score.js'
import { $, mod, mulberry32 } from '../utils.js'
import { STORY, drawScene, developed, imageCanvas, title } from './scenes.js'

export function createTimeline(selectChapter) {
  const timeline = $('timeline')
  const buttons = CHAPTERS.map((chapter, i) => {
    const button = document.createElement('button')
    button.className = 'Chapter'
    button.innerHTML = `<span>${two(i + 1)}</span><i></i>`
    button.dataset.chapter = i
    button.title = nameOf(i)
    button.setAttribute('aria-label', 'Go to ' + nameOf(i))
    button.addEventListener('click', () => selectChapter(i))
    timeline.append(button)
    return button
  })
  let current = -1,
    progress = ''
  return (i, seconds) => {
    if (i !== current) {
      if (current >= 0) {
        buttons[current].removeAttribute('aria-current')
        buttons[current].style.removeProperty('--played')
      }
      $('sectionName').textContent = nameOf(i)
      progress = ''
      current = i
      buttons[i].setAttribute('aria-current', 'step')
    }
    const chapter = CHAPTERS[i]
    const played = Math.max(
      0,
      Math.min(1, (seconds / BAR_SECONDS - chapter.start) / chapter.bars)
    )
    const next = played.toFixed(3)
    if (next !== progress) buttons[i].style.setProperty('--played', next)
    progress = next
  }
}

const statusOf = (s) => `${s.sharp} sharp · ${s.fading} fading · ${s.lost} lost`
const preferred = [5, 7, 11, 8, 5, 6]
const MAX = 96
export function createRoll(snapshot, stage, isNewTake) {
  const archive = $('archive'),
    disc = $('disc'),
    strip = $('strip'),
    print = $('selectedPrint')
  let visible = false
  let following = true
  const thumb = $('latestPrint')
  function displayLatest() {
    const last = frames.at(-1)
    if (!last) return
    if (last.chapter !== index) jump(last.chapter)
    choose(last)
  }
  const picks = Array(6).fill(null)
  const frames = []
  let number = 0,
    selected = null,
    index = 0,
    turn = 0,
    compare = false,
    busy = false
  let dirty = true,
    renderedCount = -1
  function add(summary, flash = false) {
    const canvas = imageCanvas(640, 228)
    snapshot(canvas)
    const chapter = stage.chapter
    const entry = {
      canvas,
      number: ++number,
      summary,
      chapter,
      bar: stage.bar,
      flash,
      original: STORY[chapter],
      distance: Math.abs(
        stage.bar - CHAPTERS[chapter].start - preferred[chapter]
      )
    }
    frames.push(entry)
    if (frames.length > MAX) {
      const old = frames.shift()
      if (old.chapter === index) renderedCount = -1
      if (picks[old.chapter] === old) {
        picks[old.chapter] =
          frames.find((f) => f.chapter === old.chapter) || null
        dirty = true
      }
      if (selected === old) selected = picks[index]
    }
    const pick = picks[chapter]
    if (flash || !pick || (!pick.chosen && entry.distance < pick.distance)) {
      entry.chosen = flash
      picks[chapter] = entry
      if (index === chapter && (!selected || selected === pick))
        selected = entry
      dirty = true
    }
    thumb.hidden = false
    thumb.getContext('2d').drawImage(canvas, 0, 0, thumb.width, thumb.height)
    $('filmNumber').textContent = two(number)
    thumb.classList.toggle('is-flash', flash)
    if (following && visible) displayLatest()
    else if (visible) refresh()
  }
  function choose(entry) {
    selected = entry
    compare = false
    refresh()
  }
  function change(delta) {
    turn += delta
    index = mod(turn, 6)
    disc.style.transform = `rotate(${-turn * 60}deg)`
    renderedCount = -1
    choose(picks[index])
  }
  function jump(i) {
    change(mod(i - index + 3, 6) - 3)
  }
  function refresh() {
    if (!visible) return
    if (dirty) {
      drawReel(disc, picks)
      dirty = false
    }
    disc.setAttribute('aria-valuenow', String(index + 1))
    disc.setAttribute('aria-valuetext', nameOf(index))
    $('reelIndex').textContent = two(index + 1) + ' / 06'
    $('reelCount').textContent =
      frames.length + (frames.length === 1 ? ' exposure' : ' exposures')
    $('chapterTitle').textContent = two(index + 1) + ' / ' + nameOf(index)
    const original = selected?.original || STORY[index]
    $('annotation').textContent = original.caption
    const ctx = print.getContext('2d')
    if (!selected || compare)
      drawScene(ctx, index, 0, 0, print.width, print.height, 1, original)
    else ctx.drawImage(selected.canvas, 0, 0, print.width, print.height)
    $('stamp').textContent =
      !selected || compare ? 'Original' : 'Exp. ' + two(selected.number)
    $('compare').hidden = !selected
    $('compare').textContent = compare ? 'Show exposure' : 'Show original'
    $('compare').setAttribute('aria-pressed', String(compare))
    $('followFilm').hidden = following || !stage.playing
    $('details').textContent = selected
      ? 'Bar ' + two(selected.bar + 1) + (selected.flash ? ' · Flash' : '') + (selected === picks[index] ? ' · On reel' : '')
      : 'Original photograph'
    $('keep').hidden = !selected || compare || stage.playing
    $('keep').disabled = selected === picks[index]
    $('keep').textContent =
      selected === picks[index] ? 'On reel' : 'Use on reel'
    const group = frames.filter((f) => f.chapter === index)
    // Append new exposures without rebuilding the whole filmstrip on every bar.
    const newest = group.at(-1)?.number ?? 0
    if (renderedCount !== newest) {
      const canAppend =
        renderedCount > 0 &&
        group.length === strip.children.length + 1 &&
        group.at(-2)?.number === renderedCount
      if (!canAppend) strip.replaceChildren()
      if (!group.length) {
        const message = document.createElement('p')
        message.textContent = 'No exposures yet'
        strip.append(message)
      }
      for (const f of canAppend ? group.slice(-1) : group) {
        const button = document.createElement('button')
        button.setAttribute(
          'aria-label',
          'Exposure ' + f.number + ', bar ' + (f.bar + 1)
        )
        button.dataset.exposure = String(f.number)
        button.append(f.canvas)
        button.addEventListener('click', () => choose(f))
        strip.append(button)
      }
      renderedCount = newest
    }
    for (const b of strip.querySelectorAll('button')) {
      const active = Number(b.dataset.exposure) === selected?.number
      b.setAttribute('aria-pressed', String(active))
      if (active) {
        if (b.offsetLeft < strip.scrollLeft) strip.scrollLeft = b.offsetLeft - 8
        else if (
          b.offsetLeft + b.offsetWidth >
          strip.scrollLeft + strip.clientWidth
        )
          strip.scrollLeft =
            b.offsetLeft + b.offsetWidth - strip.clientWidth + 8
      }
    }
    $('savePrint').disabled = $('saveRoll').disabled =
      stage.playing || !frames.length || busy
    $('reelStatus').textContent = stage.playing
      ? 'Pause to export'
      : frames.length && isNewTake()
        ? 'Next take replaces this film'
        : ''
  }
  function show() {
    visible = true
    archive.focus({ preventScroll: true })
    archive.scrollIntoView({ block: 'start' })
    const start = frames.length
      ? frames[frames.length - 1].chapter
      : stage.chapter
    renderedCount = -1
    following = true
    if (frames.length) displayLatest()
    else jump(start)
  }
  // The reel is part of the page. Skip its costly paints while it is off screen.
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.intersectionRatio >= 0.001
      if (visible) {
        if (following && frames.length) displayLatest()
        else refresh()
      }
    },
    { threshold: 0.001 }
  ).observe(archive)
  $('openReel').addEventListener('click', show)
  // Hold a print while browsing, even as the camera keeps shooting.
  for (const id of ['previous', 'next', 'strip', 'compare', 'keep', 'disc']) {
    $(id).addEventListener('pointerdown', () => { following = false })
    $(id).addEventListener('click', () => { following = false }, true)
  }
  $('followFilm').addEventListener('click', () => {
    following = true
    displayLatest()
  })
  $('previous').addEventListener('click', () => change(-1))
  $('next').addEventListener('click', () => change(1))
  $('compare').addEventListener('click', () => {
    compare = !compare
    refresh()
  })
  $('keep').addEventListener('click', () => {
    if (!selected || stage.playing) return
    picks[index] = selected
    selected.chosen = true
    dirty = true
    refresh()
  })
  archive.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      following = false
      change(e.key === 'ArrowLeft' ? -1 : 1)
    }
  })
  let lastWheel = -Infinity
  disc.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) return
      e.preventDefault()
      if (performance.now() - lastWheel < 230 || Math.abs(e.deltaY) < 2) return
      lastWheel = performance.now()
      following = false
      change(Math.sign(e.deltaY))
    },
    { passive: false }
  )
  let drag = null
  function angle(e) {
    const r = disc.parentElement.getBoundingClientRect()
    return (
      (Math.atan2(
        e.clientX - r.left - r.width / 2,
        r.top + r.height / 2 - e.clientY
      ) *
        180) /
      Math.PI
    )
  }
  disc.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0) return
    disc.setPointerCapture(e.pointerId)
    disc.classList.add('is-turning')
    drag = { id: e.pointerId, start: angle(e), prev: angle(e), moved: 0 }
  })
  disc.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    const a = angle(e)
    drag.moved += mod(a - drag.prev + 180, 360) - 180
    drag.prev = a
    disc.style.transform = `rotate(${-turn * 60 + drag.moved}deg)`
  })
  function release(e) {
    if (drag?.id !== e.pointerId) return
    const { moved, start } = drag
    drag = null
    disc.classList.remove('is-turning')
    if (e.type !== 'pointerup') change(0)
    else if (Math.abs(moved) < 4) change(Math.round(start / 60))
    else change(-Math.round(moved / 60))
  }
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
    disc.addEventListener(evt, release)
  function sheet() {
    const cols = Math.min(6, Math.max(2, frames.length)),
      row = 228
    const page = imageCanvas(
      cols * 496 + 24,
      Math.ceil(frames.length / cols) * row + 116
    )
    const c = page.getContext('2d')
    c.fillStyle = '#172029'
    c.fillRect(0, 0, page.width, page.height)
    c.fillStyle = '#fff3dd'
    c.font = 'bold 42px Arial,sans-serif'
    c.fillText('RECALL', 24, 60)
    c.font = '33px Arial,sans-serif'
    c.fillText('The last day of summer', 265, 60)
    c.textAlign = 'right'
    c.font = '20px monospace'
    c.fillText(frames.length + ' EXPOSURES', page.width - 26, 60)
    c.textAlign = 'left'
    frames.forEach((f, i) => {
      const x = 24 + (i % cols) * 496,
        y = 95 + Math.floor(i / cols) * row
      c.drawImage(f.canvas, x, y, 480, 171)
      c.fillStyle = '#efca96'
      c.font = '16px monospace'
      c.fillText(
        two(f.number) +
          ' / ' +
          CHAPTERS[f.chapter].name +
          '    BAR ' +
          two(f.bar + 1) +
          (f.flash ? '   FLASH' : ''),
        x,
        y + 195
      )
      c.fillStyle = '#aebfc7'
      c.font = '13px monospace'
      c.fillText(statusOf(f.summary), x, y + 212)
    })
    return page
  }
  async function download(type) {
    if (!frames.length || busy || stage.playing) return
    busy = true
    refresh()
    try {
      const page =
        type === 'poster'
          ? poster(picks, frames.length + ' exposures')
          : sheet()
      const blob = await new Promise((resolve) =>
        page.toBlob(resolve, 'image/png')
      )
      if (!blob) throw Error('Could not export PNG')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'recall-' + type + '.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
      busy = false
      refresh()
      $('reelStatus').textContent =
        'Image saved'
    } catch {
      busy = false
      refresh()
      $('reelStatus').textContent = 'Export failed. Please try again.'
    }
  }
  $('savePrint').addEventListener('click', () => download('poster'))
  $('saveRoll').addEventListener('click', () => download('contact-sheet'))
  developed.then(() => {
    dirty = true
    refresh()
  })
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => stock())
  return {
    add,
    refresh,
    redraw() {
      dirty = true
      refresh()
    },
    clear() {
      following = true
      thumb.hidden = true
      $('filmNumber').textContent = ''
      number = 0
      frames.length = 0
      selected = null
      compare = false
      picks.fill(null)
      strip.replaceChildren()
      dirty = true
      renderedCount = -1
      refresh()
    }
  }
}

// A two-exposure reel. Each position pairs the original with one moment played
// by the musician. The same drawing is used on the exported photographic print.

const two = (n) => String(n).padStart(2, '0')
const nameOf = (i) =>
  CHAPTERS[i].name.toLowerCase().replace(/^./, (s) => s.toUpperCase())
const tau = 2 * Math.PI
let fibre
function paper(c) {
  // Reuse a small tiled emulsion so opening the archive does not stall playback.
  if (!fibre) {
    fibre = imageCanvas(192, 192)
    const surface = fibre.getContext('2d')
    const random = mulberry32(1408)
    for (let i = 0; i < 2400; i++) {
      surface.fillStyle = random() < 0.5 ? '#85572215' : '#fffefa66'
      surface.fillRect(
        random() * 192,
        random() * 192,
        random() * 2 + 0.5,
        random() * 2 + 0.5
      )
    }
  }
  c.fillStyle = c.createPattern(fibre, 'repeat')
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
}
function ring(c, x, y, r, fill, stroke) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.stroke()
  }
}
function inset(c, x, y, w, h, r) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = '#273038'
  c.fill()
  c.strokeStyle = '#fffdf0'
  c.lineWidth = 3
  c.stroke()
  c.clip()
}

let base
function stock() {
  if (base) return base
  base = imageCanvas(1120, 1120)
  const c = base.getContext('2d')
  const g = c.createLinearGradient(120, 0, 930, 1090)
  g.addColorStop(0, '#fffef5')
  g.addColorStop(0.6, '#eee7d6')
  g.addColorStop(1, '#d8d0ba')
  ring(c, 560, 560, 558, g, '#9e9075')
  c.save()
  c.clip()
  paper(c)
  c.restore()
  c.translate(560, 560)
  c.lineWidth = 2
  for (const r of [551, 545, 328, 320, 229]) ring(c, 0, 0, r, null, '#836e5545')
  for (let i = 0; i < 120; i++) {
    c.rotate(tau / 120)
    c.fillStyle = '#2f4a6480'
    c.fillRect(-1.4, -536, 2, i % 10 ? 6 : 14)
  }
  return base
}
function drawReel(canvas, picks) {
  const c = canvas.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.drawImage(stock(), 0, 0)
  c.translate(560, 560)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < 6; i++) {
    c.save()
    c.rotate((tau * i) / 6)
    c.fillStyle = '#242a29'
    c.font = 'bold 36px Arial,sans-serif'
    c.fillText(two(i + 1), 0, -288)
    for (const side of [-1, 1]) {
      c.save()
      c.rotate(side * 0.245)
      inset(c, -89, -495, 178, 142, 12)
      const chosen = picks[i]
      if (side < 0)
        drawScene(c, i, -89, -495, 178, 142, 1, chosen?.original || STORY[i])
      else if (chosen) {
        const src = chosen.canvas
        const sw = (src.height * 178) / 142
        const x = Math.max(
          0,
          Math.min(
            src.width - sw,
            (chosen.original || STORY[i]).focus * src.width - sw / 2
          )
        )
        c.drawImage(src, x, 0, sw, src.height, -89, -495, 178, 142)
      } else {
        c.fillStyle = '#59636a'
        c.fillRect(-89, -495, 178, 142)
        c.fillStyle = '#ffffff65'
        c.fillRect(-17, -425, 34, 2)
      }
      c.restore()
    }
    c.save()
    c.rotate(tau / 12)
    inset(c, -11, -503, 22, 56, 4)
    c.restore()
    c.restore()
  }
  c.fillStyle = '#202624'
  c.font = 'bold 58px Arial,sans-serif'
  c.fillText('RECALL', 0, -134)
  c.font = '19px monospace'
  c.fillText('M E M O R Y   R E E L', 0, -80)
  c.font = '27px Arial,sans-serif'
  c.fillText(title, 0, 108)
  c.font = '19px monospace'
  c.fillText('80 BPM    /    04:00', 0, 159)
  c.fillStyle = '#ab392a'
  c.beginPath()
  c.moveTo(-12, -244)
  c.lineTo(12, -244)
  c.lineTo(0, -260)
  c.fill()
  ring(c, 0, 0, 50, null, '#af9e80')
  ring(c, 0, 0, 40, '#9c8d77', '#fffdf0')
  ring(c, 0, 3, 35, '#2a353a')
  ring(c, 0, 4, 30, '#667984')
}
function poster(picks, label) {
  const page = imageCanvas(1760, 2650)
  const c = page.getContext('2d')
  c.fillStyle = '#e3e2dc'
  c.fillRect(0, 0, 1760, 2650)
  paper(c)
  c.fillStyle = '#1d2424'
  c.font = 'bold 142px Arial,sans-serif'
  c.fillText('RECALL', 90, 196)
  c.textAlign = 'right'
  c.font = '52px Arial,sans-serif'
  c.fillText(title, 1670, 186)
  c.font = '27px monospace'
  c.fillText(label.toUpperCase(), 1670, 263)
  c.textAlign = 'left'
  c.fillText('MEMORY SYNTHESIZER   /   80 BPM', 95, 263)
  c.fillRect(95, 300, 1575, 2)
  const wheel = imageCanvas(1120, 1120)
  drawReel(wheel, picks)
  c.save()
  c.translate(880, 916)
  c.rotate(-0.12)
  c.shadowColor = '#15243366'
  c.shadowBlur = 40
  c.shadowOffsetY = 26
  c.drawImage(wheel, -545, -545, 1090, 1090)
  c.restore()
  for (let i = 0; i < 6; i++) {
    const x = 95 + (i % 2) * 805,
      y = 1520 + Math.floor(i / 2) * 352
    const item = picks[i]
    c.fillStyle = '#16232c'
    c.fillRect(x, y, 769, 324)
    if (item) c.drawImage(item.canvas, x + 12, y + 12, 745, 265)
    else {
      c.fillStyle = '#a9b5b5'
      c.font = '30px Arial,sans-serif'
      c.fillText('Unexposed', x + 30, y + 110)
    }
    c.fillStyle = '#ecdfbf'
    c.font = '22px monospace'
    c.fillText(two(i + 1) + '   ' + CHAPTERS[i].name, x + 17, y + 306)
    c.textAlign = 'right'
    c.fillText(item ? 'EXP. ' + two(item.number) : '—', x + 751, y + 306)
    c.textAlign = 'left'
  }
  return page
}
