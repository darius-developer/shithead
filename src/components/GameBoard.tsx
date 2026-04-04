'use client'

import { useState, useMemo, useCallback } from 'react'
import { Socket } from 'socket.io-client'
import CardComponent from './Card'

interface GameBoardProps {
  gameState: any
  playerId: string
  socket: Socket
}

export default function GameBoard({ gameState, playerId, socket }: GameBoardProps) {
  const [selectedCards, setSelectedCards] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')

  const myIndex = gameState.myIndex
  const isMyTurn = gameState.currentPlayerIndex === myIndex
  const currentPlayer = gameState.players[gameState.currentPlayerIndex]
  const me = gameState.players[myIndex]

  // Determine which source I should play from
  const mySource = useMemo(() => {
    if (gameState.myHand.length > 0) return 'hand'
    if (gameState.myFaceUp.length > 0) return 'faceUp'
    if (gameState.myFaceDown.length > 0) return 'faceDown'
    return null
  }, [gameState.myHand, gameState.myFaceUp, gameState.myFaceDown])

  // Determine playable cards
  const getTopCard = useCallback(() => {
    const pile = gameState.discardPile
    for (let i = pile.length - 1; i >= 0; i--) {
      if (pile[i].rank !== '3') return pile[i]
    }
    return null
  }, [gameState.discardPile])

  const canPlay = useCallback((card: any) => {
    if (card.rank === '2' || card.rank === '10' || card.rank === '3') return true
    const top = getTopCard()
    if (!top) return true
    if (top.rank === '7') return card.value <= 7
    return card.value >= top.value
  }, [getTopCard])

  const toggleCard = (cardId: string, card: any) => {
    if (!isMyTurn || me?.finished) return

    if (mySource === 'faceDown') {
      // Just play it immediately
      socket.emit('play-cards', { cardIds: [cardId], source: 'faceDown' }, (res: any) => {
        if (!res?.success) {
          setError(res?.error || 'Fehler')
          setTimeout(() => setError(''), 2000)
        }
      })
      return
    }

    setSelectedCards(prev => {
      const next = new Set(prev)
      if (next.has(cardId)) {
        next.delete(cardId)
      } else {
        // Only allow selecting cards of same rank
        if (next.size > 0) {
          const firstSelected = mySource === 'hand'
            ? gameState.myHand.find((c: any) => next.has(c.id))
            : gameState.myFaceUp.find((c: any) => next.has(c.id))
          if (firstSelected && firstSelected.rank !== card.rank) {
            // Replace selection
            next.clear()
          }
        }
        next.add(cardId)
      }
      return next
    })
  }

  const playSelected = () => {
    if (selectedCards.size === 0 || !isMyTurn) return

    const cardIds = Array.from(selectedCards)
    socket.emit('play-cards', { cardIds, source: mySource }, (res: any) => {
      setSelectedCards(new Set())
      if (!res?.success) {
        setError(res?.error || 'Geht nicht!')
        setTimeout(() => setError(''), 2000)
      }
    })
  }

  const pickUpPile = () => {
    if (!isMyTurn) return
    socket.emit('pick-up-pile', null, (res: any) => {
      setSelectedCards(new Set())
      if (!res?.success) {
        setError(res?.error || 'Fehler')
        setTimeout(() => setError(''), 2000)
      }
    })
  }

  // Sort hand by value
  const sortedHand = useMemo(() => {
    return [...gameState.myHand].sort((a: any, b: any) => a.value - b.value)
  }, [gameState.myHand])

  // Get opponents (everyone except me)
  const opponents = useMemo(() => {
    return gameState.players.filter((_: any, i: number) => i !== myIndex)
  }, [gameState.players, myIndex])

  const hasPlayableCards = useMemo(() => {
    if (!isMyTurn || mySource === 'faceDown') return true
    const cards = mySource === 'hand' ? gameState.myHand : gameState.myFaceUp
    return cards.some((c: any) => canPlay(c))
  }, [isMyTurn, mySource, gameState.myHand, gameState.myFaceUp, canPlay])

  return (
    <div className="h-full flex flex-col" style={{ height: '100dvh' }}>
      {/* Status bar */}
      <div className="status-bar flex items-center justify-between">
        <span className="text-[11px] text-white/40">
          🃏 {gameState.drawPileCount}
        </span>
        <span className={isMyTurn ? 'text-gold font-bold' : ''}>
          {isMyTurn ? 'Dein Zug!' : `${currentPlayer?.name} ist dran`}
        </span>
        <span className="text-[11px] text-white/40">
          {gameState.code}
        </span>
      </div>

      {/* Opponents */}
      <div className="flex-shrink-0 px-3 py-2 space-y-1.5 overflow-y-auto" style={{ maxHeight: '30%' }}>
        {opponents.map((opp: any) => {
          const oppIndex = gameState.players.findIndex((p: any) => p.id === opp.id)
          const isActive = oppIndex === gameState.currentPlayerIndex
          return (
            <div
              key={opp.id}
              className={`opponent-bar ${isActive ? 'active' : ''} ${opp.finished ? 'finished' : ''}`}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                  isActive ? 'bg-gold/30 text-gold' : 'bg-white/10'
                } ${!opp.connected ? 'opacity-40' : ''}`}>
                  {opp.finished ? `#${opp.finishOrder}` : opp.name[0].toUpperCase()}
                </div>
                <span className="text-xs font-medium truncate">{opp.name}</span>
                {!opp.connected && <span className="text-[9px] text-red-400">offline</span>}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {opp.faceDownCount > 0 && (
                  <span className="text-[10px] text-white/30">{opp.faceDownCount}↓</span>
                )}
                {opp.faceUp.length > 0 && (
                  <div className="flex gap-0.5">
                    {opp.faceUp.map((c: any) => (
                      <div key={c.id} className="w-5 h-7 rounded-[2px] bg-white flex items-center justify-center">
                        <span className={`text-[8px] font-bold ${
                          c.suit === 'hearts' || c.suit === 'diamonds' ? 'text-red-500' : 'text-gray-800'
                        }`}>
                          {c.rank}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {opp.handCount > 0 && (
                  <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded">
                    🃏{opp.handCount}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Center area: discard + draw pile */}
      <div className="flex-1 flex items-center justify-center gap-6 px-4">
        {/* Draw pile */}
        <div className="draw-pile">
          {gameState.drawPileCount > 0 && (
            <>
              <div className="card card-back" />
              <div className="draw-pile-count">{gameState.drawPileCount}</div>
            </>
          )}
        </div>

        {/* Discard pile */}
        <div className="discard-pile">
          {gameState.discardPile.length === 0 ? (
            <div className="card" style={{
              border: '2px dashed rgba(255,255,255,0.1)',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              color: 'rgba(255,255,255,0.2)',
            }}>
              leer
            </div>
          ) : (
            gameState.discardPile.map((card: any, i: number) => (
              <CardComponent
                key={card.id}
                card={card}
                className={gameState.burnAnimation ? 'burn-effect' : ''}
                style={{
                  transform: `rotate(${(i - 1) * 3}deg)`,
                  zIndex: i,
                }}
              />
            ))
          )}
          {/* Pick up button overlay */}
          {isMyTurn && !hasPlayableCards && gameState.discardPile.length > 0 && (
            <div className="pile-pickup-btn" onClick={pickUpPile}>
              Aufnehmen
            </div>
          )}
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="text-center text-red-400 text-xs py-1 animate-fade-in">
          {error}
        </div>
      )}

      {/* My table cards (face-up on top of face-down) */}
      {mySource === 'faceUp' && (
        <div className="flex-shrink-0 px-4 py-2">
          <div className="table-cards">
            {gameState.myFaceDown.map((card: any, i: number) => {
              const faceUpCard = gameState.myFaceUp[i]
              return (
                <div key={card.id} className="table-card-stack">
                  <CardComponent faceDown />
                  {faceUpCard && (
                    <CardComponent
                      card={faceUpCard}
                      selected={selectedCards.has(faceUpCard.id)}
                      playable={isMyTurn && canPlay(faceUpCard)}
                      onClick={() => toggleCard(faceUpCard.id, faceUpCard)}
                    />
                  )}
                </div>
              )
            })}
            {gameState.myFaceUp.slice(gameState.myFaceDown.length).map((card: any) => (
              <CardComponent
                key={card.id}
                card={card}
                selected={selectedCards.has(card.id)}
                playable={isMyTurn && canPlay(card)}
                onClick={() => toggleCard(card.id, card)}
              />
            ))}
          </div>
        </div>
      )}

      {/* My face-down cards (blind play phase) */}
      {mySource === 'faceDown' && (
        <div className="flex-shrink-0 px-4 py-2">
          <div className="table-cards">
            {gameState.myFaceDown.map((card: any) => (
              <CardComponent
                key={card.id}
                faceDown
                playable={isMyTurn}
                onClick={() => toggleCard(card.id, card)}
                className={isMyTurn ? 'animate-pulse-glow' : ''}
              />
            ))}
          </div>
        </div>
      )}

      {/* Show table cards as reference even when playing hand */}
      {mySource === 'hand' && (gameState.myFaceUp.length > 0 || gameState.myFaceDown.length > 0) && (
        <div className="flex-shrink-0 px-4 pt-1">
          <div className="table-cards">
            {[0, 1, 2].map(i => {
              const fd = gameState.myFaceDown[i]
              const fu = gameState.myFaceUp[i]
              if (!fd && !fu) return null
              return (
                <div key={i} className="table-card-stack scale-[0.55] origin-bottom">
                  {fd && <CardComponent faceDown />}
                  {fu && <CardComponent card={fu} />}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* My hand */}
      {mySource === 'hand' && (
        <div className="flex-shrink-0 pb-2 pt-1 w-full">
          <div className="hand-container">
            {sortedHand.map((card: any) => (
              <CardComponent
                key={card.id}
                card={card}
                selected={selectedCards.has(card.id)}
                playable={isMyTurn && canPlay(card)}
                onClick={() => toggleCard(card.id, card)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Action bar */}
      <div className="flex-shrink-0 px-4 pb-4 pt-1 flex gap-2">
        {isMyTurn && selectedCards.size > 0 && (
          <button className="btn-primary flex-1 py-3" onClick={playSelected}>
            Spielen ({selectedCards.size})
          </button>
        )}
        {isMyTurn && gameState.discardPile.length > 0 && (
          <button className="btn-danger flex-1 py-3" onClick={pickUpPile}>
            Aufnehmen
          </button>
        )}
        {!isMyTurn && !me?.finished && (
          <div className="w-full text-center text-white/40 text-sm py-3">
            Warte auf {currentPlayer?.name}...
          </div>
        )}
        {me?.finished && (
          <div className="w-full text-center text-gold text-sm py-3 font-medium">
            ✓ Du bist raus! (Platz #{me.finishOrder})
          </div>
        )}
      </div>
    </div>
  )
}
