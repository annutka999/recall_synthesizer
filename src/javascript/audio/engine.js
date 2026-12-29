// The sound engine: three voices and a texture channel, each with its own effect chain and
// its own mixer channel, plus two shared buses (reverb, delay) and a master chain.
// It knows nothing about the memory or the score; it only plays what it is told.
//
//   IMPRINT         FM bell -> Vibrato -> Filter -> Chorus -> Channel (left)
//   RECONSTRUCTION  Saw lead -> BitCrusher -> Distortion -> Tremolo -> Filter -> Channel (right)
//   RESIDUE         Saw pad -> AutoFilter -> Chorus -> Widener -> Channel (wide) + sub drone
//   GRAIN           Hiss, crackle, risers, impacts -> Channel (centre)
//   Channels -> sends to Reverb and Delay -> Master: Compressor -> Fog filter -> Limiter

import * as Tone from 'tone'

import { clamp, lerp, lvlToDb } from '../utils.js'
import { midiToFreq } from '../music/theory.js'
import { createTargetCache } from './updates.js'

// ───────── parameters -> sound ─────────
// Pure: the same numbers feed the audio nodes and the effect-chain readouts on the screen.
export function deriveSound(s) {
  const gritAmount = clamp(s.grit * 0.7 + s.tension * 0.55)
  const shiverAmount = clamp(s.shiver * 0.7 + s.tension * 0.45)
  const far = s.distance
  return {
    imprint: {
      level: lvlToDb(s.lvlImprint) - far * 8,
      index: 0.35 + s.touch * 1.5 + s.tension * 0.45,
      vibrato: 0.01 + s.blur * 0.12 + s.fade * 0.05,
      cutoff: lerp(7800, 900, Math.pow(far, 0.8)),
      chorus: 0.08 + s.blur * 0.6,
      delaySend: s.echo * 0.6,
      reverbSend: 0.14 + far * 0.7,
    },
    reconstruction: {
      level: lvlToDb(s.lvlRecon) - far * 4,
      bits: Math.round(lerp(16, 10, gritAmount)),
      crush: gritAmount * 0.12,
      drive: gritAmount * 0.16,
      tremoloRate: lerp(4, 15, shiverAmount),
      tremoloDepth: shiverAmount * 0.9,
      cutoff: lerp(1500, 6800, clamp(s.tension * 0.6 + s.touch * 0.4)),
      delaySend: 0.12 + s.echo * 0.25,
      reverbSend: 0.1 + far * 0.5,
    },
    residue: {
      level: lvlToDb(s.lvlResidue),
      cutoff: lerp(2600, 420, s.depth) * lerp(0.7, 1.35, s.color),
      chorus: 0.35 + s.depth * 0.4,
      subLevel: lvlToDb(s.sub * 0.55),
      reverbSend: 0.25 + s.depth * 0.6,
      delaySend: 0.05 + s.echo * 0.12,
    },
    master: 3 + s.tension * 1.5 - s.distance * 2, // the first memory has to be audible on a laptop too
    grain: {
      level: lvlToDb(s.lvlGrain),
      hiss: 0,
    },
  }
}

// ───────── building blocks ─────────
function createMaster() {
  const input = new Tone.Gain(1)
  const glue = new Tone.Compressor({ threshold: -20, ratio: 2.5, attack: 0.05, release: 0.3 })
  const fog = new Tone.Filter({ type: 'lowpass', frequency: 18000, rolloff: -12 })
  const rumble = new Tone.Filter({ type: 'highpass', frequency: 32, rolloff: -12 })
  const fade = new Tone.Gain(1)
  // Conservative makeup gain to leave headroom.
  const makeup = new Tone.Gain(Tone.dbToGain(6))
  const limiter = new Tone.Limiter(-4)
  // Linear output trim after limiter; no additional saturation.
  const safe = new Tone.Gain(0.9)
  input.chain(glue, fog, rumble, makeup, fade, limiter, safe, Tone.getDestination())
  return { input, fog, fade, makeup, limiter, safe }
}

async function createBuses(master) {
  const reverbIn = new Tone.Gain(1)
  const reverbHighpass = new Tone.Filter({ type: 'highpass', frequency: 240, rolloff: -12 })
  const reverb = new Tone.Reverb({ decay: 7.5, preDelay: 0.035 })
  reverb.wet.value = 1
  const reverbOut = new Tone.Gain(0.85)
  reverbIn.chain(reverbHighpass, reverb, reverbOut, master.input)
  await reverb.generate()

  const delayIn = new Tone.Gain(1)
  const delay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.42, wet: 1 })
  const delayTone = new Tone.Filter({ type: 'lowpass', frequency: 2600, rolloff: -12 })
  const delayOut = new Tone.Gain(0.6)
  delayIn.chain(delay, delayTone, delayOut, master.input)

  return { reverb: reverbIn, delay: delayIn }
}

// a mixer channel with its sends and a meter
function createStrip(pan, master, buses) {
  const channel = new Tone.Channel({ pan, volume: -20 })
  const reverbSend = new Tone.Gain(0.2)
  const delaySend = new Tone.Gain(0.1)
  channel.connect(master.input)
  channel.connect(reverbSend)
  channel.connect(delaySend)
  reverbSend.connect(buses.reverb)
  delaySend.connect(buses.delay)
  return { channel, reverbSend, delaySend }
}

// A bit crusher that works everywhere. Tone.BitCrusher needs an AudioWorklet, and browsers refuse
// to load one from a file:// page. This one quantises the level with a WaveShaper instead.
function createCrusher() {
  const input = new Tone.Gain(1)
  const output = new Tone.Gain(1)
  const dry = new Tone.Gain(1)
  const wet = new Tone.Gain(0)
  const shaper = new Tone.WaveShaper((x) => x, 8192)
  input.connect(dry)
  input.connect(shaper)
  shaper.connect(wet)
  dry.connect(output)
  wet.connect(output)
  let bits = 0
  return {
    input,
    output,
    setBits(next) {
      if (next === bits) return
      bits = next
      const levels = Math.pow(2, next - 1)
      shaper.setMap((x) => Math.round(x * levels) / levels)
    },
    setWet(amount, seconds = 0.15) {
      wet.gain.rampTo(amount, seconds)
      dry.gain.rampTo(1 - amount, seconds)
    },
  }
}

function createImprint(master, buses) {
  const strip = createStrip(-0.3, master, buses)
  const synth = new Tone.PolySynth({
    voice: Tone.FMSynth,
    maxPolyphony: 24, // long bell tails overlap: with 8 voices notes were dropped
    options: {
      harmonicity: 3.01,
      modulationIndex: 1.4,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.006, decay: 1.5, sustain: 0, release: 1.8 },
      modulation: { type: 'sine' },
      modulationEnvelope: { attack: 0.002, decay: 0.45, sustain: 0, release: 0.5 },
    },
  })
  const vibrato = new Tone.Vibrato({ frequency: 5.2, depth: 0.05 })
  const filter = new Tone.Filter({ type: 'lowpass', frequency: 5000, rolloff: -12 })
  const chorus = new Tone.Chorus({ frequency: 0.8, delayTime: 3.5, depth: 0.5, wet: 0.2 }).start()
  synth.chain(vibrato, filter, chorus, strip.channel)
  return { strip, synth, vibrato, filter, chorus }
}

function createReconstruction(master, buses) {
  const strip = createStrip(0.38, master, buses)
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.004, decay: 0.16, sustain: 0, release: 0.2 },
    filter: { Q: 3, type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.002, decay: 0.18, sustain: 0.05, release: 0.2, baseFrequency: 260, octaves: 3.6 },
  })
  const crusher = createCrusher()
  const drive = new Tone.Distortion({ distortion: 0, oversample: '2x', wet: 0.18 })
  const tremolo = new Tone.Tremolo(6, 0).start()
  const filter = new Tone.Filter({ type: 'lowpass', frequency: 3000, Q: 1, rolloff: -12 })
  synth.connect(crusher.input)
  crusher.output.chain(drive, tremolo, filter, strip.channel)

  // the heartbeat shares the channel but skips the distortion
  const pulse = new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 5,
    envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.4 },
  })
  const pulseFilter = new Tone.Filter({ type: 'lowpass', frequency: 240, rolloff: -12 })
  pulse.chain(pulseFilter, strip.channel)
  return { strip, synth, crusher, drive, tremolo, filter, pulse }
}

function createResidue(master, buses) {
  const strip = createStrip(0, master, buses)
  const pad = new Tone.PolySynth({
    voice: Tone.Synth,
    maxPolyphony: 32, // chords of up to 8 notes ring for two bars
    options: {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 18 },
      envelope: { attack: 1.2, decay: 1, sustain: 0.8, release: 3 },
    },
  })
  const autoFilter = new Tone.AutoFilter({
    frequency: '4m', baseFrequency: 300, octaves: 3.2, depth: 0.6,
  }).start()
  const chorus = new Tone.Chorus({ frequency: 0.35, delayTime: 5, depth: 0.7, spread: 180, wet: 0.5 }).start()
  const widener = new Tone.StereoWidener(0.85)
  pad.chain(autoFilter, chorus, widener, strip.channel)

  const sub = new Tone.Synth({
    oscillator: { type: 'sine' },
    portamento: 0.6,
    envelope: { attack: 2, decay: 0, sustain: 1, release: 4 },
  })
  const subGain = new Tone.Gain(0.3)
  sub.chain(subGain, strip.channel)
  return { strip, pad, autoFilter, chorus, widener, sub, subGain }
}

function createGrain(master, buses) {
  const strip = createStrip(0, master, buses)
  const hiss = new Tone.Noise('pink')
  const hissFilter = new Tone.Filter({ type: 'bandpass', frequency: 3200, Q: 0.4, rolloff: -12 })
  const hissGain = new Tone.Gain(0)
  hiss.chain(hissFilter, hissGain, strip.channel)

  const click = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.0008, decay: 0.012, sustain: 0, release: 0.01 },
  })
  const clickFilter = new Tone.Filter({ type: 'highpass', frequency: 2800 })
  const clickPan = new Tone.Panner(0)
  click.chain(clickFilter, clickPan, strip.channel)

  // reversed-cymbal swell before a recall
  const riser = new Tone.Noise('pink')
  const riserFilter = new Tone.Filter({ type: 'bandpass', frequency: 400, Q: 1.2, rolloff: -12 })
  const riserGain = new Tone.Gain(0)
  riser.chain(riserFilter, riserGain, strip.channel)

  const impact = new Tone.MembraneSynth({
    pitchDecay: 0.08,
    octaves: 6,
    envelope: { attack: 0.001, decay: 1.1, sustain: 0, release: 1.2 },
  })
  impact.volume.value = -9
  impact.connect(strip.channel)
  return { strip, hiss, hissGain, click, clickPan, riser, riserFilter, riserGain, impact }
}

// ───────── the engine ─────────
export async function createAudio() {
  const master = createMaster()
  const buses = await createBuses(master)
  const imprint = createImprint(master, buses)
  const reconstruction = createReconstruction(master, buses)
  const residue = createResidue(master, buses)
  const grain = createGrain(master, buses)

  const strips = {
    imprint: imprint.strip,
    reconstruction: reconstruction.strip,
    residue: residue.strip,
    grain: grain.strip,
  }
  let held = null // chord frozen by HOLD
  let lastClick = 0
  let lastRiser = 0
  let lastImpact = -Infinity

  const update = createTargetCache()
  const ramp = (param, value, seconds = 0.15) => update(param, value, (next) => param.rampTo(next, seconds))
  const changed = (key, value, write) => update(key, value, write)

  return {
    strips,
    master,

    // push derived values into the nodes
    apply(sound) {
      const { imprint: i, reconstruction: r, residue: p, grain: g } = sound
      ramp(strips.imprint.channel.volume, i.level)
      changed('fmIndex', i.index, (value) => imprint.synth.set({ modulationIndex: value }))
      ramp(imprint.vibrato.depth, i.vibrato)
      ramp(imprint.filter.frequency, i.cutoff)
      ramp(imprint.chorus.wet, i.chorus)
      ramp(strips.imprint.delaySend.gain, i.delaySend)
      ramp(strips.imprint.reverbSend.gain, i.reverbSend)

      ramp(strips.reconstruction.channel.volume, r.level)
      changed('crusherBits', r.bits, (value) => reconstruction.crusher.setBits(value))
      changed('crusherWet', r.crush, (value) => reconstruction.crusher.setWet(value))
      changed('distortion', r.drive, (value) => { reconstruction.drive.distortion = value })
      ramp(reconstruction.tremolo.frequency, r.tremoloRate)
      ramp(reconstruction.tremolo.depth, r.tremoloDepth)
      ramp(reconstruction.filter.frequency, r.cutoff)
      ramp(strips.reconstruction.delaySend.gain, r.delaySend)
      ramp(strips.reconstruction.reverbSend.gain, r.reverbSend)

      ramp(strips.residue.channel.volume, p.level)
      changed('padCutoff', p.cutoff, (value) => { residue.autoFilter.baseFrequency = value })
      ramp(residue.chorus.wet, p.chorus)
      ramp(residue.subGain.gain, Tone.dbToGain(p.subLevel))
      ramp(strips.residue.reverbSend.gain, p.reverbSend)
      ramp(strips.residue.delaySend.gain, p.delaySend)

      ramp(master.makeup.gain, Tone.dbToGain(sound.master), 0.3)
      ramp(strips.grain.channel.volume, g.level)
      ramp(grain.hissGain.gain, g.hiss, 0.4)
    },

    // ── notes ──
    playImprint(midi, time, velocity, seconds = 0.2) {
      imprint.synth.triggerAttackRelease(midiToFreq(midi), seconds, time, clamp(velocity))
    },
    playReconstruction(midi, time, velocity, seconds, cents = 0) {
      reconstruction.synth.detune.setValueAtTime(cents, time)
      reconstruction.synth.triggerAttackRelease(midiToFreq(midi), seconds, time, clamp(velocity))
    },
    playPulse(time, velocity) {
      reconstruction.pulse.triggerAttackRelease('A1', '8n', time, clamp(velocity))
    },
    playChord(midiNotes, time, seconds, velocity = 0.55) {
      if (held) return
      residue.pad.triggerAttackRelease(midiNotes.map(midiToFreq), seconds, time, velocity)
    },
    setSub(midi, time) {
      residue.sub.setNote(midiToFreq(midi - 12), time)
    },
    startSub(midi, time) {
      residue.sub.triggerAttack(midiToFreq(midi - 12), time)
    },

    // freeze the current chord: it sounds until released
    hold(midiNotes) {
      held = midiNotes
      residue.pad.triggerAttack(midiNotes.map(midiToFreq))
    },
    release() {
      if (!held) return
      residue.pad.triggerRelease(held.map(midiToFreq))
      held = null
    },
    get isHolding() {
      return held !== null
    },

    // ── texture ──
    // a noise source wants strictly increasing start times, so every click is pushed after the last
    crackle(time, pan) {
      const at = Math.max(time, lastClick + 0.004)
      lastClick = at
      // Clean preview: the crackle was already silent. No redundant pan automation.
    },
    riser(wanted, seconds) {
      const time = Math.max(wanted, lastRiser + 0.01)
      const end = time + seconds
      lastRiser = end + 0.05
      // The clean-audio riser gain was always zero. Preserve its timing bookkeeping
      // without running a silent noise source or scheduling unnecessary automation.
    },
    impact(time, velocity = 0.8) {
      const at = Math.max(time, lastImpact + 0.001)
      lastImpact = at
      grain.impact.triggerAttackRelease('A1', '2n', at, clamp(velocity))
    },

    // the memory goes under water for a moment
    dip(time, seconds = 1.6) {
      const f = master.fog.frequency
      f.cancelScheduledValues(time)
      f.setValueAtTime(f.value, time)
      f.exponentialRampToValueAtTime(500, time + 0.15)
      f.exponentialRampToValueAtTime(18000, time + seconds)
    },

    // outro: fade the master out and let everything ring out
    fadeOut(time, seconds) {
      master.fade.gain.cancelScheduledValues(time)
      master.fade.gain.setValueAtTime(1, time)
      master.fade.gain.linearRampToValueAtTime(0, time + seconds)
    },
    fadeIn() {
      master.fade.gain.cancelScheduledValues(0)
      master.fade.gain.value = 1
    },

    silence() {
      this.release()
      residue.pad.releaseAll()
      residue.sub.triggerRelease()
      imprint.synth.releaseAll()
    },
  }
}
