'use client'

import { useState } from 'react'
import { Socket } from 'socket.io-client'
import CardComponent from './Card'

interface SwapPhaseProps {
  gameState: any
  playerId: string
  socket: Socket
}

export default function SwapPhase({ gameState, playerId, socket }: SwapPhaseProps) {
  const [selectedHand, setSelectedHand] = useState<number | null>(null)
  const [selectedFaceUp, setSelectedFaceUp] = useState<number | null>(null)
  const me = gameState.players.find((p: any) => p.id === playerId)

  const handleHandClick = (index: number) => {
    if (selectedFaceUp !== null) {
      // Swap
      socket.emit('swap-cards', { handIndex: index, faceUpIndex: selectedFaceUp }, () => {
        setSelectedHand(null)
        setSelectedFaceUp(null)
      })
    } else {
      setSelectedHand(selectedHand === index ? null : index)
      setSelectedFaceUp(null)
    }
  }

  const handleFaceUpClick = (index: number) => {
    if (selectedHand !== null) {
      // Swap
      socket.emit('swap-cards', { handIndex: selectedHand, faceUpIndex: index }, () => {
        setSelectedHand(null)
        setSelectedFaceUp(null)
      })
    } else {
      setSelectedFaceUp(selectedFaceUp === index ? null : index)
      setSelectedHand(null)
    }
  }

  const ready = () => {
    socket.emit('player-ready')
  }

  const readyCount = gameState.players.filter((p: any) => p.ready).length

  return (
    <div className="h-full flex flex-col items-center justify-between py-6 px-4" style={{ height: '100dvh' }}>
      {/* Header */}
      <div className="text-center space-y-1">
        <h2 className="text-lg font-bold">Karten tauschen</h2>
        <p className="text-xs text-white/50">
          Tippe eine Handkarte, dann eine offene Karte zum Tauschen
        </p>
        <p className="text-xs text-white/30">
          Bereit: {readyCount}/{gameState.players.length}
        </p>
      </div>

      {/* Face-down (just indicators) */}
      <div className="space-y-2 text-center">
        <p className="text-[10px] text-white/30 uppercase tracking-wider">Verdeckte Karten</p>
        <div className="flex gap-2 justify-center">
          {gameState.myFaceDown.map((_: any, i: number) => (
            <CardComponent key={i} faceDown small />
          ))}
        </div>
      </div>

      {/* Face-up */}
      <div className="space-y-2 text-center">
        <p className="text-[10px] text-white/30 uppercase tracking-wider">Offene Karten</p>
        <div className="flex gap-3 justify-center">
          {gameState.myFaceUp.map((card: any, i: number) => (
            <CardComponent
              key={card.id}
              card={card}
              selected={selectedFaceUp === i}
              playable
              onClick={() => handleFaceUpClick(i)}
            />
          ))}
        </div>
      </div>

      {/* Hand */}
      <div className="space-y-2 text-center w-full">
        <p className="text-[10px] text-white/30 uppercase tracking-wider">Deine Hand</p>
        <div className="hand-container">
          {gameState.myHand.map((card: any, i: number) => (
            <CardComponent
              key={card.id}
              card={card}
              selected={selectedHand === i}
              playable
              onClick={() => handleHandClick(i)}
            />
          ))}
        </div>
      </div>

      {/* Ready button */}
      <button
        className={`btn-primary w-full max-w-xs ${me?.ready ? 'opacity-50' : ''}`}
        onClick={ready}
        disabled={me?.ready}
      >
        {me?.ready ? '✓ Bereit! Warte auf andere...' : 'Bereit!'}
      </button>
    </div>
  )
}
