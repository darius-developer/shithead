'use client'

import { useState, useMemo, useCallback } from 'react'
import { Socket } from 'socket.io-client'
import CardComponent from './Card'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
}

export default function GameBoard({ gameState, playerId, socket }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [showPileOverlay, setShowPileOverlay] = useState(false)

  const myIdx = gameState.myIndex
  const isMyTurn = gameState.currentPlayerIndex === myIdx
  const current = gameState.players[gameState.currentPlayerIndex]
  const me = gameState.players[myIdx]

  const mySource = useMemo((): 'hand' | 'faceUp' | 'faceDown' | null => {
    if (gameState.myHand.length > 0) return 'hand'
    if (gameState.myFaceUp.length > 0) return 'faceUp'
    if (gameState.myFaceDown.length > 0) return 'faceDown'
    return null
  }, [gameState.myHand, gameState.myFaceUp, gameState.myFaceDown])

  // Rules: 2=reset, 7=limbo, 8=transparent, 10=burn
  const getTopCard = useCallback(() => {
    const pile = gameState.discardPile
    for (let i = pile.length - 1; i >= 0; i--) {
      if (pile[i].rank !== '8') return pile[i]
    }
    return null
  }, [gameState.discardPile])

  const canPlay = useCallback((card: any) => {
    if (card.rank === '2' || card.rank === '10' || card.rank === '8') return true
    const top = getTopCard()
    if (!top) return true
    if (top.rank === '7') return card.value <= 7
    return card.value >= top.value
  }, [getTopCard])

  const toggleCard = (cardId: string, card: any) => {
    if (!isMyTurn || me?.finished) return

    if (mySource === 'faceDown') {
      socket.emit('play-cards', { cardIds: [cardId], source: 'faceDown' }, (res: any) => {
        if (!res?.success) { setError(res?.error || 'Fehler'); setTimeout(() => setError(''), 2000) }
      })
      return
    }

    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(cardId)) {
        next.delete(cardId)
      } else {
        if (next.size > 0) {
          const cards = mySource === 'hand' ? gameState.myHand : gameState.myFaceUp
          const first = cards.find((c: any) => next.has(c.id))
          if (first && first.rank !== card.rank) next.clear()
        }
        next.add(cardId)
      }
      return next
    })
  }

  const playSelected = () => {
    if (selected.size === 0 || !isMyTurn) return
    socket.emit('play-cards', { cardIds: Array.from(selected), source: mySource }, (res: any) => {
      setSelected(new Set())
      if (!res?.success) { setError(res?.error || 'Geht nicht!'); setTimeout(() => setError(''), 2000) }
    })
  }

  const pickUp = () => {
    if (!isMyTurn) return
    socket.emit('pick-up-pile', null, (res: any) => {
      setSelected(new Set())
      if (!res?.success) { setError(res?.error || 'Fehler'); setTimeout(() => setError(''), 2000) }
    })
  }

  const sortedHand = useMemo(() => [...gameState.myHand].sort((a: any, b: any) => a.value - b.value), [gameState.myHand])

  const opponents = useMemo(() => gameState.players.filter((_: any, i: number) => i !== myIdx), [gameState.players, myIdx])

  const hasPlayable = useMemo(() => {
    if (!isMyTurn || mySource === 'faceDown') return true
    const cards = mySource === 'hand' ? gameState.myHand : gameState.myFaceUp
    return cards.some((c: any) => canPlay(c))
  }, [isMyTurn, mySource, gameState.myHand, gameState.myFaceUp, canPlay])

  return (
    <div className="h-[100dvh] flex flex-col">
      {/* Top bar */}
      <div className="topbar">
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-white/25 font-mono">{gameState.code}</span>
        </div>
        <div className={`text-sm font-bold ${isMyTurn ? 'glow-text' : 'text-white/60'}`}>
          {isMyTurn ? 'Dein Zug!' : `${current?.name}`}
        </div>
        <div className="flex items-center gap-2 text-[10px] text-white/25">
          <span>{gameState.drawPileCount} Karten</span>
        </div>
      </div>

      {/* Opponents */}
      <div className="flex-shrink-0 px-3 py-2 space-y-1.5" style={{ maxHeight: '28%', overflowY: 'auto' }}>
        {opponents.map((opp: any) => {
          const oi = gameState.players.findIndex((p: any) => p.id === opp.id)
          const active = oi === gameState.currentPlayerIndex
          return (
            <div key={opp.id} className={`opp-bar ${active ? 'is-turn' : ''} ${opp.finished ? 'is-done' : ''}`}>
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold
                  ${active ? 'bg-yellow-500/20 text-yellow-400 pulse-ring' : 'bg-white/8 text-white/50'}
                  ${!opp.connected ? 'opacity-30' : ''}`}>
                  {opp.finished ? `#${opp.finishOrder}` : opp.name[0].toUpperCase()}
                </div>
                <span className="text-[13px] font-semibold truncate">{opp.name}</span>
                {!opp.connected && <span className="text-[8px] text-red-400/70 font-medium">offline</span>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {opp.faceUp.length > 0 && (
                  <div className="flex gap-[2px]">
                    {opp.faceUp.map((c: any) => (
                      <div key={c.id} className="w-[18px] h-[26px] rounded-[3px] bg-white/90 flex items-center justify-center">
                        <span className={`text-[7px] font-black ${c.suit === 'hearts' || c.suit === 'diamonds' ? 'text-red-500' : 'text-gray-700'}`}>
                          {c.rank}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {opp.faceDownCount > 0 && (
                  <div className="flex gap-[2px]">
                    {Array.from({ length: opp.faceDownCount }).map((_, i) => (
                      <div key={i} className="w-[18px] h-[26px] rounded-[3px] bg-blue-900/60 border border-blue-800/30" />
                    ))}
                  </div>
                )}
                {opp.handCount > 0 && (
                  <div className="text-[10px] bg-white/8 text-white/40 px-2 py-0.5 rounded-md font-bold">
                    {opp.handCount}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Center: piles */}
      <div className="flex-1 flex items-center justify-center gap-8 px-4">
        {/* Draw pile */}
        <div className="text-center space-y-1">
          {gameState.drawPileCount > 0 ? (
            <div className="draw-stack">
              <div className="card card-back" style={{ position: 'relative', zIndex: 3 }} />
              <div className="absolute inset-0 flex items-center justify-center z-10 text-white/30 text-xs font-bold pointer-events-none">
                {gameState.drawPileCount}
              </div>
            </div>
          ) : (
            <div className="card" style={{ border: '1.5px dashed rgba(255,255,255,0.06)', borderRadius: 8 }} />
          )}
        </div>

        {/* Discard pile */}
        <div className="text-center space-y-1">
          <div className="pile-zone" onClick={() => gameState.discardPile.length > 0 && setShowPileOverlay(true)} style={{ cursor: gameState.discardPile.length > 0 ? 'pointer' : 'default' }}>
            {gameState.discardPile.length === 0 ? (
              <div className="card" style={{
                border: '1.5px dashed rgba(255,255,255,0.08)', borderRadius: 8,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span className="text-[9px] text-white/10 uppercase tracking-wider font-semibold">Ablage</span>
              </div>
            ) : (
              gameState.discardPile.map((card: any, i: number) => (
                <CardComponent
                  key={card.id}
                  card={card}
                  className={gameState.burnAnimation ? 'burn-fx' : ''}
                  style={{
                    transform: `rotate(${(i - Math.floor(gameState.discardPile.length / 2)) * 4}deg)`,
                    zIndex: i,
                  }}
                />
              ))
            )}
            {isMyTurn && !hasPlayable && gameState.discardPile.length > 0 && (
              <div className="pickup-overlay" onClick={(e) => { e.stopPropagation(); pickUp() }}>Aufnehmen</div>
            )}
          </div>
          {gameState.discardPileCount > 0 && (
            <div className="text-[9px] text-white/15 font-medium">{gameState.discardPileCount} Karten</div>
          )}
        </div>
      </div>

      {/* Last played card banner (especially for face-down reveals) */}
      {gameState.lastPlayedCard && gameState.lastAction && (
        <div className={`flex items-center justify-center gap-2 py-1.5 px-3 mx-4 rounded-lg fade-in ${
          gameState.lastPlayedPickedUp ? 'bg-red-950/40 border border-red-500/20' : 'bg-white/5 border border-white/10'
        }`}>
          <div className={`w-[28px] h-[40px] rounded-[4px] bg-white flex items-center justify-center flex-shrink-0 ${
            gameState.lastPlayedCard.suit === 'hearts' || gameState.lastPlayedCard.suit === 'diamonds' ? 'text-red-500' : 'text-gray-700'
          }`}>
            <span className="text-[10px] font-black">{gameState.lastPlayedCard.rank}</span>
          </div>
          <span className="text-[11px] text-white/60 font-medium truncate">{gameState.lastAction}</span>
        </div>
      )}

      {/* Error */}
      {error && <div className="text-center text-red-400 text-xs py-1 fade-in font-medium">{error}</div>}

      {/* Table cards reference (small) when playing hand */}
      {mySource === 'hand' && (gameState.myFaceUp.length > 0 || gameState.myFaceDown.length > 0) && (
        <div className="flex-shrink-0 flex justify-center gap-2 px-4 pb-1">
          {[0, 1, 2].map(i => {
            const fd = gameState.myFaceDown[i]
            const fu = gameState.myFaceUp[i]
            if (!fd && !fu) return null
            return (
              <div key={i} className="relative" style={{ width: 'calc(var(--card-w) * 0.5)', height: 'calc(var(--card-h) * 0.5)' }}>
                {fd && <div className="absolute inset-0 rounded-[4px] bg-blue-900/40 border border-blue-800/20" />}
                {fu && (
                  <div className={`absolute inset-0 rounded-[4px] bg-white/90 flex items-center justify-center z-[1] ${
                    fu.suit === 'hearts' || fu.suit === 'diamonds' ? 'text-red-500' : 'text-gray-700'
                  }`}>
                    <span className="text-[8px] font-black">{fu.rank}</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Face-up cards */}
      {mySource === 'faceUp' && (
        <div className="flex-shrink-0 px-4 py-2">
          <div className="table-cards-row">
            {gameState.myFaceDown.map((fd: any, i: number) => {
              const fu = gameState.myFaceUp[i]
              return (
                <div key={fd.id} className="table-stack">
                  <CardComponent faceDown />
                  {fu && (
                    <CardComponent
                      card={fu}
                      selected={selected.has(fu.id)}
                      playable={isMyTurn && canPlay(fu)}
                      notPlayable={isMyTurn && !canPlay(fu)}
                      onClick={() => toggleCard(fu.id, fu)}
                    />
                  )}
                </div>
              )
            })}
            {gameState.myFaceUp.slice(gameState.myFaceDown.length).map((fu: any) => (
              <CardComponent
                key={fu.id}
                card={fu}
                selected={selected.has(fu.id)}
                playable={isMyTurn && canPlay(fu)}
                notPlayable={isMyTurn && !canPlay(fu)}
                onClick={() => toggleCard(fu.id, fu)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Face-down cards (blind) */}
      {mySource === 'faceDown' && (
        <div className="flex-shrink-0 px-4 py-2">
          <div className="table-cards-row">
            {gameState.myFaceDown.map((card: any) => (
              <CardComponent
                key={card.id}
                faceDown
                playable={isMyTurn}
                onClick={() => toggleCard(card.id, card)}
                className={isMyTurn ? 'pulse-ring' : ''}
              />
            ))}
          </div>
        </div>
      )}

      {/* Hand */}
      {mySource === 'hand' && (
        <div className="flex-shrink-0 w-full pb-1">
          <div className="hand-area">
            {sortedHand.map((card: any) => (
              <CardComponent
                key={card.id}
                card={card}
                selected={selected.has(card.id)}
                playable={isMyTurn && canPlay(card)}
                notPlayable={isMyTurn && !canPlay(card)}
                onClick={() => toggleCard(card.id, card)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Action bar */}
      <div className="flex-shrink-0 px-4 pb-4 pt-2 flex gap-2" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        {isMyTurn && selected.size > 0 && (
          <button className="btn btn-gold flex-1" onClick={playSelected}>
            Spielen{selected.size > 1 ? ` (${selected.size})` : ''}
          </button>
        )}
        {isMyTurn && gameState.discardPile.length > 0 && (
          <button className="btn btn-red flex-1" onClick={pickUp}>
            Aufnehmen
          </button>
        )}
        {isMyTurn && selected.size === 0 && gameState.discardPile.length === 0 && mySource !== 'faceDown' && (
          <div className="w-full text-center text-white/30 text-sm py-3 font-medium">
            Spiele eine Karte
          </div>
        )}
        {!isMyTurn && !me?.finished && (
          <div className="w-full text-center text-white/25 text-sm py-3">
            {current?.name} ist dran...
          </div>
        )}
        {me?.finished && (
          <div className="w-full text-center text-sm py-3 font-semibold glow-text">
            Platz #{me.finishOrder} - Du bist raus!
          </div>
        )}
      </div>

      {/* Pile overlay */}
      {showPileOverlay && gameState.fullDiscardPile && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4" onClick={() => setShowPileOverlay(false)}>
          <div className="w-full max-w-[400px] max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-white/80 text-sm font-bold">Ablagestapel ({gameState.fullDiscardPile.length} Karten)</h3>
              <button className="text-white/40 hover:text-white/80 text-xl leading-none px-2" onClick={() => setShowPileOverlay(false)}>&times;</button>
            </div>
            <div className="overflow-y-auto flex-1 grid grid-cols-5 gap-1.5 pb-4">
              {gameState.fullDiscardPile.map((card: any, i: number) => (
                <div key={card.id} className="relative">
                  <CardComponent card={card} style={{ position: 'relative', transform: 'none' }} />
                  <div className="absolute top-0 left-0 bg-black/60 text-white/40 text-[7px] font-bold px-1 rounded-br-[3px]">{i + 1}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
