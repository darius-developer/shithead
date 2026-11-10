'use client'

import { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { avatarHue } from '@/lib/cards'
import { canVibrate, setSetting, useSettings } from '@/lib/feedback'
import Card from './Card'

export function Avatar({ id, name, size = 40, turn, offline, children }: {
  id: string; name: string; size?: number; turn?: boolean; offline?: boolean; children?: ReactNode
}) {
  return (
    <div
      className={`avatar ${turn ? 'is-turn' : ''} ${offline ? 'is-offline' : ''}`}
      style={{ ['--size' as any]: `${size}px`, ['--hue' as any]: avatarHue(id) }}
    >
      {children ?? (name?.[0] || '?').toUpperCase()}
    </div>
  )
}

export function Sheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title?: string; children: ReactNode
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="sheet"
            role="dialog"
            aria-label={title}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 380 }}
          >
            <div className="sheet-grip" />
            <div className="flex items-center justify-between mb-4">
              {title && <h2 className="font-display text-xl font-extrabold">{title}</h2>}
              <button className="icon-btn ml-auto" onClick={onClose} aria-label="Schließen"><IconClose /></button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

const RULES = [
  { rank: '2', title: 'Reset', text: 'Geht auf alles. Danach ist wieder jede Karte erlaubt.' },
  { rank: '7', title: 'Höchstens 7', text: 'Der Nächste muss 7 oder kleiner legen – oder eine Sonderkarte.' },
  { rank: '8', title: 'Geist', text: 'Ist unsichtbar: Es zählt die Karte darunter.' },
  { rank: '10', title: 'Burn', text: 'Der Stapel brennt weg und du bist gleich nochmal dran.' },
]

export function SpecialCardsRow({ w = '44px' }: { w?: string }) {
  return (
    <div className="flex justify-center gap-3">
      {RULES.map((r, i) => (
        <div key={r.rank} className="flex flex-col items-center gap-1.5">
          <Card card={{ id: `rule-${r.rank}`, rank: r.rank, suit: i % 2 ? 'spades' : 'hearts', value: 0 }} w={w} style={{ cursor: 'default' }} />
          <span className="text-[11px] font-semibold text-[color:var(--muted)]">{r.title}</span>
        </div>
      ))}
    </div>
  )
}

export function RulesContent() {
  return (
    <div className="space-y-5 text-[15px] leading-relaxed text-[color:var(--muted)]">
      <div className="space-y-3">
        {RULES.map((r, i) => (
          <div key={r.rank} className="flex items-center gap-4">
            <Card card={{ id: `rr-${r.rank}`, rank: r.rank, suit: i % 2 ? 'clubs' : 'diamonds', value: 0 }} w="42px" style={{ cursor: 'default' }} />
            <div><strong className="text-[color:var(--text)]">{r.title}.</strong> {r.text}</div>
          </div>
        ))}
      </div>
      <div className="panel p-4 space-y-2 text-[14px]">
        <p><strong className="text-[color:var(--text)]">Aufbau:</strong> Jeder hat 3 verdeckte, 3 offene und 3 Handkarten. Vor dem Start darfst du Hand- und offene Karten tauschen.</p>
        <p><strong className="text-[color:var(--text)]">Legen:</strong> Gleich hoch oder höher als die oberste Karte. Gleiche Werte darfst du zusammen legen.</p>
        <p><strong className="text-[color:var(--text)]">Vier gleiche</strong> auf dem Stapel oder in der Hand verbrennen.</p>
        <p><strong className="text-[color:var(--text)]">Kannst du nicht legen,</strong> nimmst du den Stapel auf.</p>
        <p><strong className="text-[color:var(--text)]">Reihenfolge:</strong> Hand → offene Karten → verdeckte Karten blind. Wer zuletzt Karten hat, ist der Shithead.</p>
      </div>
    </div>
  )
}

export function SettingsContent({ onRules, onLeave }: { onRules?: () => void; onLeave?: () => void }) {
  const s = useSettings()
  return (
    <div className="space-y-2">
      <Row label="Klänge" hint="Karten legen, Burn, Du bist dran" on={s.sound} onToggle={() => setSetting('sound', !s.sound)} />
      <Row
        label="Vibration"
        hint={canVibrate() ? 'Kurzes Rütteln, wenn du dran bist' : 'Wird von diesem Gerät nicht unterstützt'}
        on={s.haptics && canVibrate()}
        disabled={!canVibrate()}
        onToggle={() => setSetting('haptics', !s.haptics)}
      />
      {onRules && <button className="btn btn-ghost w-full mt-3" onClick={onRules}>Spielregeln</button>}
      {onLeave && <button className="btn btn-ghost w-full text-[color:var(--danger)]" onClick={onLeave}>Spiel verlassen</button>}
    </div>
  )
}

function Row({ label, hint, on, disabled, onToggle }: { label: string; hint: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
  return (
    <button
      className={`w-full flex items-center gap-4 text-left p-4 rounded-2xl bg-white/[.04] ${disabled ? 'opacity-50' : ''}`}
      onClick={disabled ? undefined : onToggle}
      role="switch"
      aria-checked={on}
    >
      <div className="flex-1">
        <div className="font-semibold">{label}</div>
        <div className="text-[13px] text-[color:var(--faint)]">{hint}</div>
      </div>
      <span className={`toggle ${on ? 'on' : ''}`} />
    </button>
  )
}

export const IconClose = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
)
export const IconMenu = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
)
export const IconSettings = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
)
export const IconShare = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v13M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
)
export const IconCopy = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
)
export const IconStack = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"><rect x="7" y="3" width="12" height="16" rx="2" /><path d="M4 7v12a2 2 0 0 0 2 2h9" /></svg>
)
