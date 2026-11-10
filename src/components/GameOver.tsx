'use client'

import { useState } from 'react'
import { Socket } from 'socket.io-client'
import { motion } from 'motion/react'
import CardComponent from './Card'
import { Avatar } from './ui'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
  onLeave: () => void
}

interface StatCategory {
  key: string
  label: string
  emoji: string
  desc: string
  getValue: (stats: any) => number
  format?: (stats: any) => string
  lowestWins?: boolean
}

const STAT_CATEGORIES: StatCategory[] = [
  {
    key: 'pilePickups', label: 'Müllsammler', emoji: '🗑️', desc: 'Am öftesten aufgenommen',
    getValue: s => s.pilePickups,
    format: s => `${s.pilePickups}× (${s.cardsPickedUp} Karten)`,
  },
  { key: 'burnsCaused', label: 'Pyromane', emoji: '🔥', desc: 'Meiste Burns', getValue: s => s.burnsCaused },
  { key: 'failedBlindPlays', label: 'Blindgänger', emoji: '🙈', desc: 'Blind daneben', getValue: s => s.failedBlindPlays },
  { key: 'successfulBlindPlays', label: 'Scharfschütze', emoji: '🎯', desc: 'Blind getroffen', getValue: s => s.successfulBlindPlays },
  { key: 'multiCardPlays', label: 'Combo-King', emoji: '👑', desc: 'Mehrere auf einmal', getValue: s => s.multiCardPlays },
  { key: 'largestPickup', label: 'Größter Fang', emoji: '📦', desc: 'Größter Stapel', getValue: s => s.largestPickup, format: s => `${s.largestPickup} Karten` },
  {
    key: 'totalTurns', label: 'Speedrunner', emoji: '⚡', desc: 'Wenigste Züge',
    getValue: s => s.totalTurns, lowestWins: true, format: s => `${s.totalTurns} Züge`,
  },
  { key: 'sevensPlayed', label: 'Limbo-Lord', emoji: '🛡️', desc: 'Meiste Siebener', getValue: s => s.sevensPlayed },
  { key: 'twosPlayed', label: 'Reset-Master', emoji: '🔄', desc: 'Meiste Zweier', getValue: s => s.twosPlayed },
]

export default function GameOver({ gameState, playerId, socket, onLeave }: Props) {
  const [showTable, setShowTable] = useState(false)
  const shithead = gameState.players.find((p: any) => p.id === gameState.shithead)
  const isHost = playerId === gameState.hostId
  const iAmShithead = playerId === gameState.shithead
  const gameStats = gameState.gameStats || {}
  const sessionStats = gameState.sessionStats || { gamesPlayed: 0, playerStats: {} }
  const allPlayers = gameState.players as any[]

  const rankings = [...allPlayers]
    .filter((p: any) => p.id !== gameState.shithead)
    .sort((a: any, b: any) => a.finishOrder - b.finishOrder)

  const activeCategories = STAT_CATEGORIES.filter(cat =>
    allPlayers.some(p => gameStats[p.id] && cat.getValue(gameStats[p.id]) > 0)
  )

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

  const medal = ['🥇', '🥈', '🥉']

  return (
    <div data-testid="gameover" className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[560px] px-5 flex flex-col gap-7" style={{ paddingTop: 'max(28px, var(--safe-t))', paddingBottom: 'max(28px, var(--safe-b))' }}>
        {!iAmShithead && <Confetti />}

        {/* Reveal */}
        <div className="flex flex-col items-center gap-4 text-center">
          <motion.div
            initial={{ rotateY: 180, scale: .6, opacity: 0 }}
            animate={{ rotateY: 0, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 140, damping: 14, delay: .15 }}
            className="w-[96px] h-[134px] rounded-[12px] bg-[color:var(--ivory)] flex items-center justify-center text-[64px] shadow-[0_20px_50px_rgba(0,0,0,.45)]"
            style={{ boxShadow: '0 0 0 3px var(--gold), 0 20px 50px rgba(0,0,0,.45)' }}
          >
            💩
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .45 }}>
            <p className="text-[17px] text-[color:var(--muted)] font-semibold">
              {iAmShithead ? 'Diesmal hat es dich erwischt' : `${shithead?.name ?? 'Jemand'} ist der`}
            </p>
            <h1 className="wordmark text-[46px] leading-none mt-1">SHITHEAD</h1>
          </motion.div>
        </div>

        {/* Ranking */}
        <div className="flex flex-col gap-2">
          {rankings.map((p: any, i: number) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: .6 + i * .08 }}
              className={`panel flex items-center gap-3 py-3 px-4 ${i === 0 ? '!border-[color:var(--gold)]/40 bg-[rgba(231,195,106,.08)]' : ''}`}
            >
              <span className="text-[24px] w-8 text-center">{medal[i] || <span className="text-[16px] font-bold text-[color:var(--faint)]">{i + 1}.</span>}</span>
              <Avatar id={p.id} name={p.name} size={36} />
              <span className="font-semibold flex-1 truncate">{p.name}{p.id === playerId && <span className="text-[color:var(--faint)] font-medium"> (du)</span>}</span>
              {p.winnerCard && <CardComponent card={p.winnerCard} w="30px" style={{ cursor: 'default' }} title="Letzte Karte" />}
            </motion.div>
          ))}
          {shithead && (
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: .6 + rankings.length * .08 }}
              className="panel flex items-center gap-3 py-3 px-4 !border-red-400/30 bg-red-900/20"
            >
              <span className="text-[24px] w-8 text-center">💩</span>
              <Avatar id={shithead.id} name={shithead.name} size={36} />
              <span className="font-semibold flex-1 truncate text-red-200">{shithead.name}{iAmShithead && <span className="font-medium opacity-70"> (du)</span>}</span>
            </motion.div>
          )}
        </div>

        {/* Awards */}
        {activeCategories.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="label">Auszeichnungen</span>
              <button className="text-[13px] font-semibold gold-text" onClick={() => setShowTable(v => !v)}>
                {showTable ? 'Weniger' : 'Alle Zahlen'}
              </button>
            </div>
            {!showTable ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeCategories.map((cat, i) => {
                  const bestId = getBestPlayerId(cat)
                  const best = allPlayers.find(p => p.id === bestId)
                  const s = bestId ? gameStats[bestId] : null
                  return (
                    <motion.div
                      key={cat.key}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: .8 + i * .05 }}
                      className={`panel p-3 flex flex-col gap-1 ${bestId === playerId ? '!border-[color:var(--gold)]/50' : ''}`}
                    >
                      <div className="text-[22px] leading-none">{cat.emoji}</div>
                      <div className="font-display font-extrabold text-[15px] leading-tight">{cat.label}</div>
                      <div className="text-[12px] text-[color:var(--faint)]">{cat.desc}</div>
                      <div className="mt-1 text-[14px] font-semibold truncate">{best?.name ?? '–'}</div>
                      {s && <div className="text-[12px] gold-text font-semibold">{cat.format ? cat.format(s) : `${cat.getValue(s)}×`}</div>}
                    </motion.div>
                  )
                })}
              </div>
            ) : (
              <div className="panel overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className="text-left py-2.5 px-3 font-medium text-[color:var(--faint)]"></th>
                      {allPlayers.map((p: any) => (
                        <th key={p.id} className="py-2.5 px-2 font-semibold text-center whitespace-nowrap">
                          {p.name}{p.id === playerId && <span className="gold-text ml-1">•</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeCategories.map(cat => {
                      const bestId = getBestPlayerId(cat)
                      return (
                        <tr key={cat.key} className="border-b border-white/5 last:border-0">
                          <td className="py-2.5 px-3 text-left whitespace-nowrap"><span className="mr-1.5">{cat.emoji}</span>{cat.label}</td>
                          {allPlayers.map((p: any) => {
                            const s = gameStats[p.id]
                            if (!s) return <td key={p.id} className="py-2.5 px-2 text-center text-[color:var(--faint)]">–</td>
                            const val = cat.getValue(s)
                            return (
                              <td key={p.id} className={`py-2.5 px-2 text-center tabular ${p.id === bestId ? 'gold-text font-bold' : val === 0 ? 'text-[color:var(--faint)]' : ''}`}>
                                {val}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Session head-to-head */}
        {sessionStats.gamesPlayed > 1 && (
          <div className="flex flex-col gap-3">
            <span className="label">Diese Runde · {sessionStats.gamesPlayed} Spiele</span>
            <div className="panel overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b border-white/10 text-[color:var(--faint)]">
                    <th className="text-left py-2.5 px-3 font-medium">Name</th>
                    <th className="py-2.5 px-2 font-medium" title="Siege">🏆</th>
                    <th className="py-2.5 px-2 font-medium" title="Shithead">💩</th>
                    <th className="py-2.5 px-2 font-medium">Ø Platz</th>
                    <th className="py-2.5 px-2 font-medium">Siegquote</th>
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
                      <tr key={ss.id} className="border-b border-white/5 last:border-0 text-center tabular">
                        <td className="py-2.5 px-3 text-left font-semibold">{ss.name}{ss.id === playerId && <span className="gold-text ml-1">•</span>}</td>
                        <td className="py-2.5 px-2">{ss.wins}</td>
                        <td className="py-2.5 px-2">{ss.shitheadCount}</td>
                        <td className="py-2.5 px-2">{ss.avgPos}</td>
                        <td className="py-2.5 px-2">{ss.winPct} %</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-3 pb-2">
          {isHost ? (
            <button data-testid="new-game" className="btn btn-gold w-full text-[17px]" onClick={() => socket.emit('new-game')}>
              Nochmal spielen
            </button>
          ) : (
            <div className="text-center text-[color:var(--muted)] py-3 font-medium">Der Gastgeber startet die nächste Runde</div>
          )}
          <button className="btn btn-ghost w-full" onClick={onLeave}>Verlassen</button>
        </div>
      </div>
    </div>
  )
}

function Confetti() {
  const colors = ['#e7c36a', '#f6dc94', '#ef4444', '#3b82f6', '#8b5cf6', '#fbf8f0']
  const pieces = Array.from({ length: 28 }, (_, i) => i)
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden>
      {pieces.map(i => {
        const left = (i * 37) % 100
        const delay = (i % 7) * .12
        const dur = 2.2 + (i % 5) * .35
        return (
          <motion.span
            key={i}
            className="absolute top-[-20px] block rounded-[2px]"
            style={{ left: `${left}%`, width: 8, height: 12, background: colors[i % colors.length] }}
            initial={{ y: -20, rotate: 0, opacity: 1 }}
            animate={{ y: '105vh', rotate: 360 + i * 40, x: [(i % 2 ? 1 : -1) * 10, (i % 2 ? -1 : 1) * 30], opacity: [1, 1, 0] }}
            transition={{ duration: dur, delay, ease: 'easeIn' }}
          />
        )
      })}
    </div>
  )
}
