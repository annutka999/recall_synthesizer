// The prints on the masthead and the film roll under the camera.
// Prints are the three photographs painted into small canvases, with a paper border from CSS.
// The roll gets one new frame for every bar: a copy of the screen at that moment, developing,
// so after the piece it is a contact sheet of how the memory was lost.

import { SCENE_KINDS, createPen, paintScene } from './scenes.js'

export function paintPrints(root) {
  root.querySelectorAll('canvas[data-scene]').forEach((canvas) => {
    paintScene(createPen(canvas), canvas.dataset.scene, 7)
  })
  return SCENE_KINDS
}

const MAX_FRAMES = 96

export function createRoll(root, snapshot) {
  const strip = root.querySelector('.Roll__strip')
  const count = root.querySelector('.Roll__count')
  let number = 0

  return {
    add(chapterName) {
      number++
      const frame = document.createElement('figure')
      frame.className = 'Frame is-developing'
      const canvas = document.createElement('canvas')
      canvas.width = 240
      canvas.height = 150
      snapshot(canvas)
      const caption = document.createElement('figcaption')
      caption.innerHTML = `<b>${String(number).padStart(2, '0')}</b><span>${chapterName}</span>`
      frame.append(canvas, caption)
      strip.append(frame)
      while (strip.children.length > MAX_FRAMES) strip.firstElementChild.remove()
      strip.scrollTo({ left: strip.scrollWidth, behavior: 'smooth' })
      count.textContent = `${number} exposed`
      setTimeout(() => frame.classList.remove('is-developing'), 2200)
    },
    clear() {
      strip.replaceChildren()
      number = 0
      count.textContent = 'empty'
    },
  }
}
