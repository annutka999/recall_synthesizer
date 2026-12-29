// Rec: the sound of the instrument (and only that) saved as a WAV file.

import * as Tone from 'tone'

async function encodeWav(buffer) {
  const channels = buffer.numberOfChannels
  const size = buffer.length * channels * 2 + 44
  const view = new DataView(new ArrayBuffer(size))
  const write = (offset, text) =>
    [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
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
  const data = Array.from({ length: channels }, (_, c) =>
    buffer.getChannelData(c)
  )
  // Decoded browser audio can overshoot full scale. Trim only the exported
  // file, with a single gain for both channels, keeping the entire mix intact.
  const ceiling = 0.97
  let peak = ceiling
  for (let start = 0; start < buffer.length; start += 262144) {
    if (start > 0) await new Promise((resolve) => setTimeout(resolve, 0))
    const end = Math.min(start + 262144, buffer.length)
    for (const channel of data) {
      for (let i = start; i < end; i++)
        peak = Math.max(peak, Math.abs(channel[i]))
    }
  }
  const trim = ceiling / peak
  let offset = 44
  for (let i = 0; i < buffer.length; i++) {
    // Yield often enough to let the audio scheduler run during a long export.
    if (i > 0 && i % 65536 === 0)
      await new Promise((resolve) => setTimeout(resolve, 0))
    for (let c = 0; c < channels; c++) {
      const v = data[c][i] * trim
      view.setInt16(offset, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      offset += 2
    }
  }
  return new Blob([view], { type: 'audio/wav' })
}

export function createRecorder({ ensureRunning, getAudio, log, link }) {
  let recorder = null
  let phase = 'idle'
  let stopRequested = false

  async function start() {
    if (phase !== 'idle') return
    phase = 'starting'
    stopRequested = false
    try {
      await ensureRunning()
      if (stopRequested) {
        phase = 'idle'
        return
      }
      if (!recorder) {
        recorder = new Tone.Recorder()
        getAudio().master.safe.connect(recorder)
      }
      await recorder.start()
      phase = 'recording'
      if (stopRequested) return stop()
      log('REC', 'started')
    } catch (error) {
      phase = 'idle'
      throw error
    }
  }

  async function stop() {
    if (phase === 'starting') {
      stopRequested = true
      return
    }
    if (phase !== 'recording') return
    phase = 'saving'
    log('REC', 'preparing WAV…')
    try {
      const blob = await recorder.stop()
      if (!blob.size) throw Error('Recording too short')
      const decoded = await Tone.getContext().rawContext.decodeAudioData(
        await blob.arrayBuffer()
      )
      const url = URL.createObjectURL(await encodeWav(decoded))
      // Keep the last valid take accessible if a new export fails.
      const previous = link.getAttribute('href')
      link.href = url
      link.download =
        'recall-' + new Date().toISOString().replace(/[-:T.Z]/g, '') + '.wav'
      link.hidden = false
      link.click()
      if (previous) URL.revokeObjectURL(previous)
      log('REC', 'WAV ready')
    } catch (error) {
      console.error('RECALL WAV export failed', error)
      log('REC', 'Could not save this take. Record a longer passage.')
    } finally {
      phase = 'idle'
    }
  }

  return {
    toggle: () => (phase === 'idle' ? start() : stop()),
    stop,
    get active() {
      return phase === 'recording'
    },
    get saving() {
      return phase === 'saving'
    }
  }
}
