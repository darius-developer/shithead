'use client'

import { useState } from 'react'
import { Socket } from 'socket.io-client'
import { AnimatePresence, motion } from 'motion/react'
import { Avatar, IconCopy, IconShare, IconClose } from './ui'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
  onLeave: () => void
  onRules: () => void
}

const MAX = 6

export default function Lobby({ gameState, playerId, socket, onLeave, onRules }: Props) {
  const [copied, setCopied] = useState(false)
  const isHost = playerId === gameState.hostId
  const count = gameState.players.length

  const flash = () => { setCopied(true); setTimeout(() => setCopied(false), 1800) }

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(gameState.code)
    } catch {
      const el = document.createElement('textarea')
      el.value = gameState.code; document.body.appendChild(el)
      el.select(); document.execCommand('copy'); document.body.removeChild(el)
    }
    flash()
  }

  const share = async () => {
    const url = `${window.location.origin}?code=${gameState.code}`
    try {
      if (navigator.share) await navigator.share({ title: 'Shithead', text: `Spiel mit! Code: ${gameState.code}`, url })
      else { await navigator.clipboard.writeText(url); flash() }
    } catch {}
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="min-h-full flex flex-col items-center justify-center px-5 py-8" style={{ paddingTop: 'max(28px, var(--safe-t))', paddingBottom: 'max(28px, var(--safe-b))' }}>
        <div className="w-full max-w-[440px] flex flex-col gap-6">
          <div className="panel p-6 text-center flex flex-col items-center gap-4">
            <span className="label">Spielcode</span>
            <button data-testid="lobby-code" className="flex gap-2" onClick={copyCode} aria-label={`Code ${gameState.code} kopieren`}>
              {gameState.code.split('').map((ch: string, i: number) => (
                <motion.span
                  key={i}
                  initial={{ rotateX: 90, opacity: 0 }}
                  animate={{ rotateX: 0, opacity: 1 }}
                  transition={{ delay: i * .06, type: 'spring', stiffness: 300, damping: 20 }}
                  className="font-display font-extrabold text-[34px] w-[48px] h-[60px] rounded-xl flex items-center justify-center bg-black/30 border border-white/10 gold-text"
                >
                  {ch}
                </motion.span>
              ))}
            </button>
            <div className="flex gap-2 w-full">
              <button className={`btn flex-1 ${count < 2 ? 'btn-gold' : 'btn-ghost'}`} onClick={share}><IconShare /> Einladen</button>
              <button className="btn btn-ghost" onClick={copyCode} aria-label="Code kopieren"><IconCopy /> {copied ? 'Kopiert' : 'Kopieren'}</button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <span className="label">Spieler</span>
              <span className="label tabular">{count} / {MAX}</span>
            </div>
            <AnimatePresence initial={false}>
              {gameState.players.map((p: any) => (
                <motion.div
                  key={p.id}
                  layout
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  className="panel flex items-center gap-3 py-3 px-4"
                >
                  <Avatar id={p.id} name={p.name} offline={!p.connected} />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{p.name}{p.id === playerId && <span className="text-[color:var(--faint)] font-medium"> (du)</span>}</div>
                    {p.id === gameState.hostId && <div className="text-[12px] gold-text font-semibold">Gastgeber</div>}
                    {!p.connected && <div className="text-[12px] text-[color:var(--danger)]">offline</div>}
                  </div>
                  {isHost && p.id !== playerId && (
                    <button
                      className="icon-btn"
                      aria-label={`${p.name} entfernen`}
                      onClick={() => socket.emit('kick-player', { targetId: p.id })}
                    >
                      <IconClose />
                    </button>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {Array.from({ length: Math.max(0, 2 - count) }).map((_, i) => (
              <div key={`empty-${i}`} className="flex items-center gap-3 py-3 px-4 rounded-[20px] border border-dashed border-white/10 text-[color:var(--faint)]">
                <div className="w-10 h-10 rounded-full border border-dashed border-white/15" />
                <span className="text-[14px]">Wartet auf Mitspieler …</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3">
            {isHost ? (
              <button data-testid="start" className="btn btn-gold w-full text-[17px]" onClick={() => socket.emit('start-game', null, () => {})} disabled={count < 2}>
                {count < 2 ? 'Mindestens 2 Spieler' : `Spiel starten · ${count} Spieler`}
              </button>
            ) : (
              <div className="text-center text-[color:var(--muted)] py-3 font-medium">
                <span className="inline-block w-2 h-2 rounded-full bg-[color:var(--gold)] animate-pulse mr-2" />
                Der Gastgeber startet gleich
              </div>
            )}
            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={onRules}>Regeln</button>
              <button className="btn btn-ghost flex-1" onClick={onLeave}>Verlassen</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
