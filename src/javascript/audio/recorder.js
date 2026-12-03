// Rec: the sound of the instrument (and only that) saved as a WAV file.

import * as Tone from 'tone'

import { formatClock } from '../utils.js'

function encodeWav(buffer) {
  const channels = buffer.numberOfChannels
  const size = buffer.length * channels * 2 + 44
  const view = new DataView(new ArrayBuffer(size))
  const write = (offset, text) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
  write(0, 'RIFF')
  view.setUint32(4, size - 8, true)
  write(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  write(36, 'data')
  view.setUint32(40, size - 44, true)
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c))
  let offset = 44
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < channels; c++) {
      const v = Math.max(-1, Math.min(1, data[c][i]))
      view.setInt16(offset, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      offset += 2
    }
  }
  return new Blob([view], { type: 'audio/wav' })
}

export function createRecorder({ button, ensureRunning, getAudio, log }) {
  let recorder = null
  let timer = null
  let startedAt = 0

  async function toggle() {
    if (timer) {
      clearInterval(timer)
      timer = null
      button.classList.remove('is-recording')
      button.textContent = 'Saving…'
      const blob = await recorder.stop()
      const decoded = await Tone.getContext().rawContext.decodeAudioData(await blob.arrayBuffer())
      const url = URL.createObjectURL(encodeWav(decoded))
      const name = `recall-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.wav`
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      button.textContent = 'Rec'
      log('REC', `saved · ${name}`)
      return
    }
    await ensureRunning()
    if (!recorder) {
      recorder = new Tone.Recorder()
      getAudio().master.safe.connect(recorder)
    }
    await recorder.start()
    startedAt = performance.now()
    button.classList.add('is-recording')
    button.textContent = 'Stop 00:00'
    timer = setInterval(() => (button.textContent = `Stop ${formatClock((performance.now() - startedAt) / 1000)}`), 500)
    log('REC', 'started')
  }
  return { toggle, get active() { return timer !== null } }
}
