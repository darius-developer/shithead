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

interface StatCategory {
  key: string
  label: string
  emoji: string
  getValue: (stats: any) => number
  format?: (stats: any) => string
  lowestWins?: boolean
}

const STAT_CATEGORIES: StatCategory[] = [
  {
    key: 'pilePickups', label: 'Müllsammler', emoji: '🗑️',
    getValue: s => s.pilePickups,
    format: s => `${s.pilePickups} (${s.cardsPickedUp} Karten)`,
  },
  { key: 'burnsCaused', label: 'Pyromane', emoji: '🔥', getValue: s => s.burnsCaused },
  { key: 'failedBlindPlays', label: 'Blindgänger', emoji: '🙈', getValue: s => s.failedBlindPlays },
  { key: 'successfulBlindPlays', label: 'Scharfschütze', emoji: '🎯', getValue: s => s.successfulBlindPlays },
  { key: 'multiCardPlays', label: 'Combo-King', emoji: '👑', getValue: s => s.multiCardPlays },
  { key: 'largestPickup', label: 'Größter Fang', emoji: '📦', getValue: s => s.largestPickup },
  {
    key: 'totalTurns', label: 'Speedrunner', emoji: '⚡',
    getValue: s => s.totalTurns, lowestWins: true,
  },
  { key: 'sevensPlayed', label: 'Limbo-Lord', emoji: '🛡️', getValue: s => s.sevensPlayed },
  { key: 'twosPlayed', label: 'Reset-Master', emoji: '🔄', getValue: s => s.twosPlayed },
]

export default function GameOver({ gameState, playerId, socket, onLeave }: Props) {
  const shithead = gameState.players.find((p: any) => p.id === gameState.shithead)
  const isHost = playerId === gameState.hostId
  const iAmShithead = playerId === gameState.shithead
  const gameStats = gameState.gameStats || {}
  const sessionStats = gameState.sessionStats || { gamesPlayed: 0, playerStats: {} }

  const rankings = [...gameState.players]
    .filter((p: any) => p.id !== gameState.shithead)
    .sort((a: any, b: any) => a.finishOrder - b.finishOrder)

  const allPlayers = gameState.players as any[]

  // Filter stat categories: only show where at least one player has value > 0
  const activeCategories = STAT_CATEGORIES.filter(cat =>
    allPlayers.some(p => gameStats[p.id] && cat.getValue(gameStats[p.id]) > 0)
  )

  // Find highlight (best) player per category
  function getBestPlayerId(cat: StatCategory): string | null {
    let bestId: string | null = null
    let bestVal = cat.lowestWins ? Infinity : -1
    for (const p of allPlayers) {
      const s = gameStats[p.id]
      if (!s) continue
      const v = cat.getValue(s)
      if (v === 0) continue
      if (cat.lowestWins ? v < bestVal : v > bestVal) {
        bestVal = v
        bestId = p.id
      }
    }
    return bestId
  }

  return (
    <div className="h-[100dvh] flex flex-col items-center justify-start p-6 overflow-y-auto">
      <div className="w-full max-w-[420px] space-y-6 text-center py-4">
        {/* Big reveal */}
        <div className="space-y-3 slide-up">
          <div className="text-7xl bounce-in" style={{ animationDelay: '0.1s' }}>💩</div>
          <div className="space-y-1">
            <p className="text-base text-white/50 font-medium">
              {iAmShithead ? 'DU bist der' : `${shithead?.name} ist der`}
            </p>
            <h1 className="text-4xl font-black glow-text tracking-tight">SHITHEAD</h1>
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

        {/* Per-Game Stats */}
        {activeCategories.length > 0 && (
          <div className="fade-in" style={{ animationDelay: '0.4s' }}>
            <h2 className="text-sm font-bold text-white/40 uppercase tracking-widest mb-3">Spielstatistiken</h2>
            <div className="glass overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left py-2 px-2 font-medium text-white/40"></th>
                    {allPlayers.map((p: any) => (
                      <th key={p.id} className="py-2 px-2 font-semibold text-white/70 text-center whitespace-nowrap">
                        {p.name}
                        {p.id === playerId && <span className="text-yellow-400 ml-1">•</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeCategories.map(cat => {
                    const bestId = getBestPlayerId(cat)
                    return (
                      <tr key={cat.key} className="border-b border-white/5 last:border-0">
                        <td className="py-2 px-2 text-left whitespace-nowrap">
                          <span className="mr-1">{cat.emoji}</span>
                          <span className="text-white/50">{cat.label}</span>
                        </td>
                        {allPlayers.map((p: any) => {
                          const s = gameStats[p.id]
                          if (!s) return <td key={p.id} className="py-2 px-2 text-center text-white/20">-</td>
                          const val = cat.getValue(s)
                          const isBest = p.id === bestId
                          const display = cat.format ? cat.format(s) : String(val)
                          return (
                            <td key={p.id} className={`py-2 px-2 text-center ${isBest ? 'text-yellow-400 font-bold' : val === 0 ? 'text-white/20' : 'text-white/70'}`}>
                              {display}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Session Head-to-Head */}
        {sessionStats.gamesPlayed > 1 && (
          <div className="fade-in" style={{ animationDelay: '0.5s' }}>
            <h2 className="text-sm font-bold text-white/40 uppercase tracking-widest mb-3">
              Head-to-Head ({sessionStats.gamesPlayed} Spiele)
            </h2>
            <div className="glass overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left py-2 px-3 font-medium text-white/40">Name</th>
                    <th className="py-2 px-2 text-center font-medium text-white/40">🏆</th>
                    <th className="py-2 px-2 text-center font-medium text-white/40">💩</th>
                    <th className="py-2 px-2 text-center font-medium text-white/40">Ø Platz</th>
                    <th className="py-2 px-2 text-center font-medium text-white/40">Win%</th>
                  </tr>
                </thead>
                <tbody>
                  {allPlayers
                    .map((p: any) => {
                      const ss = sessionStats.playerStats[p.id]
                      if (!ss || ss.gamesParticipated === 0) return null
                      const avgPos = (ss.totalFinishPosition / ss.gamesParticipated).toFixed(1)
                      const winPct = Math.round((ss.wins / ss.gamesParticipated) * 100)
                      return { ...ss, id: p.id, avgPos, winPct }
                    })
                    .filter(Boolean)
                    .sort((a: any, b: any) => b.winPct - a.winPct)
                    .map((ss: any) => (
                      <tr key={ss.id} className="border-b border-white/5 last:border-0">
                        <td className="py-2 px-3 text-left font-semibold text-white/80">
                          {ss.name}
                          {ss.id === playerId && <span className="text-yellow-400 ml-1 text-[9px]">DU</span>}
                        </td>
                        <td className="py-2 px-2 text-center text-white/70">{ss.wins}</td>
                        <td className="py-2 px-2 text-center text-white/70">{ss.shitheadCount}</td>
                        <td className="py-2 px-2 text-center text-white/70">{ss.avgPos}</td>
                        <td className="py-2 px-2 text-center text-white/70">{ss.winPct}%</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-3 pt-2 fade-in" style={{ animationDelay: '0.6s' }}>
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
