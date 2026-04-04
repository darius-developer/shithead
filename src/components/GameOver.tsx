'use client'

import { Socket } from 'socket.io-client'

interface GameOverProps {
  gameState: any
  playerId: string
  socket: Socket
  onLeave: () => void
}

export default function GameOver({ gameState, playerId, socket, onLeave }: GameOverProps) {
  const shithead = gameState.players.find((p: any) => p.id === gameState.shithead)
  const isHost = playerId === gameState.hostId
  const iAmShithead = playerId === gameState.shithead

  // Sort players by finish order
  const rankings = [...gameState.players]
    .filter((p: any) => p.id !== gameState.shithead)
    .sort((a: any, b: any) => a.finishOrder - b.finishOrder)

  const newGame = () => {
    socket.emit('new-game')
  }

  return (
    <div className="h-full flex flex-col items-center justify-center p-6" style={{ height: '100dvh' }}>
      <div className="w-full max-w-sm space-y-8 text-center">
        {/* Shithead reveal */}
        <div className="space-y-4 animate-slide-up">
          <div className="text-7xl animate-bounce">💩</div>
          <h1 className="text-3xl font-black">
            {iAmShithead ? 'DU bist der' : `${shithead?.name} ist`}
          </h1>
          <div className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400">
            SHITHEAD
          </div>
        </div>

        {/* Rankings */}
        <div className="space-y-2">
          {rankings.map((p: any, i: number) => (
            <div
              key={p.id}
              className={`flex items-center gap-3 py-2 px-4 rounded-xl ${
                i === 0 ? 'bg-gold/20' : 'bg-white/5'
              }`}
            >
              <span className="text-lg font-bold text-white/50 w-8">
                {i === 0 ? '🏆' : `#${i + 1}`}
              </span>
              <span className="font-semibold flex-1 text-left">{p.name}</span>
              {p.id === playerId && (
                <span className="text-[10px] text-gold">DU</span>
              )}
            </div>
          ))}
          {/* Shithead at the bottom */}
          <div className="flex items-center gap-3 py-2 px-4 rounded-xl bg-red-900/20 border border-red-800/30">
            <span className="text-lg w-8">💩</span>
            <span className="font-semibold flex-1 text-left text-red-300">
              {shithead?.name}
            </span>
            {iAmShithead && (
              <span className="text-[10px] text-red-400">DU</span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-4">
          {isHost ? (
            <button className="btn-primary w-full" onClick={newGame}>
              Nochmal spielen!
            </button>
          ) : (
            <div className="text-white/40 text-sm">
              Warte auf den Host...
            </div>
          )}
          <button className="btn-secondary w-full" onClick={onLeave}>
            Verlassen
          </button>
        </div>
      </div>
    </div>
  )
}
