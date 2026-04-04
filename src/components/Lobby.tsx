'use client'

import { useState } from 'react'
import { Socket } from 'socket.io-client'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
  onLeave: () => void
}

export default function Lobby({ gameState, playerId, socket, onLeave }: Props) {
  const [copied, setCopied] = useState(false)
  const isHost = playerId === gameState.hostId
  const count = gameState.players.length

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(gameState.code)
    } catch {
      const el = document.createElement('textarea')
      el.value = gameState.code; document.body.appendChild(el)
      el.select(); document.execCommand('copy'); document.body.removeChild(el)
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000)
  }

  const share = async () => {
    const url = `${window.location.origin}?code=${gameState.code}`
    try {
      if (navigator.share) await navigator.share({ title: 'Shithead', text: `Code: ${gameState.code}`, url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) }
    } catch {}
  }

  return (
    <div className="h-[100dvh] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[360px] space-y-6">
        {/* Code display */}
        <div className="glass-dark p-6 text-center space-y-2">
          <p className="text-[11px] text-white/30 uppercase tracking-[3px] font-semibold">Spielcode</p>
          <div
            className="text-[42px] font-black tracking-[8px] cursor-pointer active:scale-95 transition-transform glow-text"
            onClick={copyCode}
          >
            {gameState.code}
          </div>
          <p className="text-[11px] text-white/25">
            {copied ? '\u2713 Kopiert!' : 'Antippen zum Kopieren'}
          </p>
        </div>

        <button className="btn btn-glass w-full text-sm" onClick={share}>
          Einladung teilen
        </button>

        {/* Players */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] text-white/25 uppercase tracking-[2px] font-semibold">Spieler</span>
            <span className="text-[10px] text-white/25">{count}/6</span>
          </div>
          {gameState.players.map((p: any) => (
            <div key={p.id} className="glass flex items-center justify-between py-3 px-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-white/10 to-white/5 flex items-center justify-center text-sm font-bold text-white/70">
                  {p.name[0].toUpperCase()}
                </div>
                <div>
                  <span className="font-semibold text-sm">{p.name}</span>
                  {p.id === gameState.hostId && (
                    <span className="ml-2 text-[9px] bg-yellow-500/15 text-yellow-400 px-2 py-0.5 rounded-full font-bold tracking-wider">HOST</span>
                  )}
                </div>
              </div>
              {isHost && p.id !== playerId && (
                <button className="w-7 h-7 rounded-full bg-red-500/10 flex items-center justify-center text-red-400/50 hover:text-red-400 hover:bg-red-500/20 transition-colors text-xs"
                  onClick={() => socket.emit('kick-player', { targetId: p.id })}>
                  \u2715
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          {isHost ? (
            <button className="btn btn-gold w-full" onClick={() => socket.emit('start-game', null, () => {})} disabled={count < 2}>
              {count < 2 ? 'Warte auf Mitspieler...' : 'Spiel starten'}
            </button>
          ) : (
            <div className="text-center text-white/30 text-sm py-4 font-medium">Warte auf den Host...</div>
          )}
          <button className="btn btn-glass w-full text-sm" onClick={onLeave}>Verlassen</button>
        </div>

        {/* Rules */}
        <details className="text-white/20">
          <summary className="cursor-pointer text-center text-[11px] hover:text-white/40 transition-colors tracking-wider uppercase font-semibold">
            Spielregeln
          </summary>
          <div className="mt-3 glass-dark p-5 space-y-2 text-[12px] text-white/45 leading-relaxed">
            <p><strong className="text-white/60">Setup:</strong> 3 verdeckte, 3 offene, 3 Handkarten. Tausche Hand- und offene Karten vor Spielbeginn.</p>
            <p><strong className="text-blue-400/80">2 = Reset:</strong> Auf alles spielbar. Danach geht jede Karte.</p>
            <p><strong className="text-orange-400/80">7 = Limbo:</strong> N\u00e4chster muss \u22647 spielen (oder Spezialkarte).</p>
            <p><strong className="text-purple-400/80">8 = Ghost:</strong> Unsichtbar! N\u00e4chster muss die Karte DARUNTER schlagen.</p>
            <p><strong className="text-red-400/80">10 = Burn:</strong> Stapel weg! Du bist nochmal dran.</p>
            <p><strong className="text-white/60">Mehrere:</strong> Gleiche Karten zusammen spielen. 4 gleiche auf dem Stapel = Burn!</p>
            <p><strong className="text-white/60">4 in der Hand:</strong> Hast du 4 gleiche auf der Hand, werden sie automatisch verbrannt.</p>
            <p><strong className="text-white/60">Ende:</strong> Hand leer \u2192 offene Karten \u2192 verdeckte blind. Letzter = Shithead!</p>
          </div>
        </details>
      </div>
    </div>
  )
}
