'use client'

import { useState } from 'react'
import { Socket } from 'socket.io-client'

interface LobbyProps {
  gameState: any
  playerId: string
  socket: Socket
  onLeave: () => void
}

export default function Lobby({ gameState, playerId, socket, onLeave }: LobbyProps) {
  const [copied, setCopied] = useState(false)
  const isHost = playerId === gameState.hostId

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(gameState.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback
      const el = document.createElement('input')
      el.value = gameState.code
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const startGame = () => {
    socket.emit('start-game', null, (res: any) => {
      if (!res.success) {
        alert(res.error)
      }
    })
  }

  const shareLink = async () => {
    const url = `${window.location.origin}?code=${gameState.code}`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Shithead', text: `Komm ins Spiel! Code: ${gameState.code}`, url })
      } else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {}
  }

  return (
    <div className="h-full flex flex-col items-center justify-center p-6" style={{ height: '100dvh' }}>
      <div className="w-full max-w-sm space-y-6">
        {/* Header */}
        <div className="text-center space-y-1">
          <p className="text-white/50 text-sm">Spielcode</p>
          <div
            className="text-4xl font-black tracking-[0.3em] cursor-pointer active:scale-95 transition-transform"
            onClick={copyCode}
          >
            {gameState.code}
          </div>
          <p className="text-xs text-gold/80">
            {copied ? '✓ Kopiert!' : 'Antippen zum Kopieren'}
          </p>
        </div>

        {/* Share button */}
        <button className="btn-secondary w-full" onClick={shareLink}>
          📤 Einladung teilen
        </button>

        {/* Players */}
        <div className="space-y-2">
          <p className="text-xs text-white/40 uppercase tracking-wider">
            Spieler ({gameState.players.length}/6)
          </p>
          {gameState.players.map((p: any, i: number) => (
            <div
              key={p.id}
              className="flex items-center justify-between py-3 px-4 rounded-xl bg-white/5"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-gold/40 to-gold/20 flex items-center justify-center text-sm font-bold">
                  {p.name[0].toUpperCase()}
                </div>
                <span className="font-semibold">{p.name}</span>
                {p.id === gameState.hostId && (
                  <span className="text-[10px] bg-gold/20 text-gold px-2 py-0.5 rounded-full font-medium">
                    HOST
                  </span>
                )}
              </div>
              {isHost && p.id !== playerId && (
                <button
                  className="text-xs text-red-400/60 hover:text-red-400"
                  onClick={() => socket.emit('kick-player', { targetId: p.id })}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          {isHost ? (
            <button
              className="btn-primary w-full"
              onClick={startGame}
              disabled={gameState.players.length < 2}
            >
              {gameState.players.length < 2 ? 'Warte auf Mitspieler...' : 'Spiel starten!'}
            </button>
          ) : (
            <div className="text-center text-white/50 text-sm py-3">
              Warte bis der Host startet...
            </div>
          )}

          <button className="btn-secondary w-full" onClick={onLeave}>
            Verlassen
          </button>
        </div>

        {/* Rules */}
        <details className="text-white/30 text-xs">
          <summary className="cursor-pointer hover:text-white/50 transition-colors text-center">
            Spielregeln
          </summary>
          <div className="mt-3 space-y-2 text-white/50 bg-white/5 rounded-xl p-4">
            <p><strong className="text-gold/80">Setup:</strong> 3 verdeckte, 3 offene, 3 Handkarten. Vor dem Spiel kannst du Hand- und offene Karten tauschen.</p>
            <p><strong className="text-gold/80">Spielen:</strong> Lege eine Karte gleich oder höher als die oberste. Kannst du nicht? Nimm den Stapel!</p>
            <p><strong className="text-gold/80">2 = Reset:</strong> Kann auf alles gelegt werden. Danach geht alles.</p>
            <p><strong className="text-gold/80">3 = Unsichtbar:</strong> Nächster muss die Karte darunter schlagen.</p>
            <p><strong className="text-gold/80">7 = Limbo:</strong> Nächster muss ≤7 spielen.</p>
            <p><strong className="text-gold/80">10 = Burn:</strong> Stapel weg! Du bist nochmal dran.</p>
            <p><strong className="text-gold/80">4 Gleiche:</strong> Auch Burn!</p>
            <p><strong className="text-gold/80">Ende:</strong> Hand leer → offene Karten → verdeckte blind spielen. Letzter = Shithead 💩</p>
          </div>
        </details>
      </div>
    </div>
  )
}
