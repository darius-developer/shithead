// Sounds (synthesised with WebAudio, no audio files) and vibration.
// Sound is OFF by default; vibration is on by default (only Android browsers support it).

import { useSyncExternalStore } from 'react'

type Settings = { sound: boolean; haptics: boolean }
const KEY = 'sh-settings'
let settings: Settings = { sound: false, haptics: true }
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    settings = { ...settings, ...saved }
  } catch {}
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  settings = { ...settings, [key]: value }
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch {}
  listeners.forEach(l => l())
  if (key === 'sound' && value) { unlockAudio(); play('select') }
  if (key === 'haptics' && value) vibrate(20)
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    () => settings,
    () => settings,
  )
}

export const canVibrate = () => typeof navigator !== 'undefined' && 'vibrate' in navigator

export function vibrate(pattern: number | number[]) {
  if (!settings.haptics || !canVibrate()) return
  try { navigator.vibrate(pattern) } catch {}
}

let ctx: AudioContext | null = null
let master: GainNode | null = null

export function unlockAudio() {
  if (typeof window === 'undefined') return
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.35
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
}

function noiseBurst(t: number, dur: number, freq: number, q: number, gain: number) {
  if (!ctx || !master) return
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = ctx.createBufferSource()
  src.buffer = buf
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(bp).connect(g).connect(master)
  src.start(t); src.stop(t + dur)
}

function tone(t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number) {
  if (!ctx || !master) return
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t); o.stop(t + dur + 0.02)
}

export type Sfx = 'select' | 'play' | 'deal' | 'pickup' | 'burn' | 'turn' | 'win' | 'lose' | 'error'

export function play(name: Sfx) {
  if (!settings.sound) return
  unlockAudio()
  if (!ctx) return
  const t = ctx.currentTime + 0.005
  switch (name) {
    case 'select': tone(t, 900, 0.05, 0.12, 'triangle'); break
    case 'play': noiseBurst(t, 0.09, 1800, 0.9, 0.9); tone(t, 180, 0.08, 0.2, 'sine', 90); break
    case 'deal': noiseBurst(t, 0.05, 2600, 1.2, 0.5); break
    case 'pickup':
      for (let i = 0; i < 4; i++) noiseBurst(t + i * 0.045, 0.06, 1400 + i * 200, 1, 0.5)
      break
    case 'burn':
      noiseBurst(t, 0.6, 500, 0.4, 1.1)
      tone(t, 120, 0.5, 0.25, 'sawtooth', 50)
      break
    case 'turn': tone(t, 660, 0.12, 0.18); tone(t + 0.1, 990, 0.16, 0.16); break
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0.22, 0.16, 'triangle')); break
    case 'lose': [392, 330, 262].forEach((f, i) => tone(t + i * 0.14, f, 0.3, 0.16, 'triangle')); break
    case 'error': tone(t, 220, 0.12, 0.15, 'square', 180); break
  }
}
