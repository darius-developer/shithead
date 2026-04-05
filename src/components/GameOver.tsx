'use client'

import { Socket } from 'socket.io-client'
import CardComponent from './Card'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
  onLeave: () => void
}

const PLACE_EMOJI = ['', '\ud83e\udd47', '\ud83e\udd48', '\ud83e\udd49', '4', '5']

export default function GameOver({ gameState, playerId, socket, onLeave }: Props) {
  const shithead = gameState.players.find((p: any) => p.id === gameState.shithead)
  const isHost = playerId === gameState.hostId
  const iAmShithead = playerId === gameState.shithead

  const rankings = [...gameState.players]
    .filter((p: any) => p.id !== gameState.shithead)
    .sort((a: any, b: any) => a.finishOrder - b.finishOrder)

  return (
    <div className="h-[100dvh] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[360px] space-y-8 text-center">
        {/* Big reveal */}
        <div className="space-y-4 slide-up">
          <div className="text-8xl bounce-in" style={{ animationDelay: '0.1s' }}>💩</div>
          <div className="space-y-1">
            <p className="text-lg text-white/50 font-medium">
              {iAmShithead ? 'DU bist der' : `${shithead?.name} ist der`}
            </p>
            <h1 className="text-5xl font-black glow-text tracking-tight">SHITHEAD</h1>
          </div>
        </div>

        {/* Rankings */}
        <div className="space-y-2 fade-in" style={{ animationDelay: '0.3s' }}>
          {rankings.map((p: any, i: number) => (
            <div key={p.id} className={`glass flex items-center gap-3 py-3 px-4 ${i === 0 ? 'border-yellow-500/20' : ''}`}>
              <span className="text-lg w-8 text-center">
                {PLACE_EMOJI[i + 1] || `#${i + 1}`}
              </span>
              <span className="font-semibold flex-1 text-left text-sm">{p.name}</span>
              {p.winnerCard && (
                <div className="flex-shrink-0" style={{ width: 24, height: 34 }}>
                  <CardComponent card={p.winnerCard} style={{ width: 24, height: 34, fontSize: '6px', position: 'relative', transform: 'none' }} className="mini-winner-card" />
                </div>
              )}
              {p.id === playerId && <span className="text-[9px] text-yellow-400 font-bold tracking-wider">DU</span>}
            </div>
          ))}
          {/* Shithead */}
          <div className="glass flex items-center gap-3 py-3 px-4 border-red-500/20 bg-red-950/20">
            <span className="text-lg w-8 text-center">💩</span>
            <span className="font-semibold flex-1 text-left text-sm text-red-300">{shithead?.name}</span>
            {iAmShithead && <span className="text-[9px] text-red-400 font-bold tracking-wider">DU</span>}
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2 fade-in" style={{ animationDelay: '0.5s' }}>
          {isHost ? (
            <button className="btn btn-gold w-full" onClick={() => socket.emit('new-game')}>
              Nochmal spielen!
            </button>
          ) : (
            <div className="text-white/25 text-sm py-2 font-medium">Host startet neues Spiel...</div>
          )}
          <button className="btn btn-glass w-full text-sm" onClick={onLeave}>
            Verlassen
          </button>
        </div>
      </div>
    </div>
  )
}
