'use client'

import { useState } from 'react'
import { Socket } from 'socket.io-client'
import CardComponent from './Card'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
}

export default function SwapPhase({ gameState, playerId, socket }: Props) {
  const [selHand, setSelHand] = useState<number | null>(null)
  const [selFaceUp, setSelFaceUp] = useState<number | null>(null)
  const me = gameState.players.find((p: any) => p.id === playerId)

  const tapHand = (i: number) => {
    if (me?.ready) return
    if (selFaceUp !== null) {
      socket.emit('swap-cards', { handIndex: i, faceUpIndex: selFaceUp }, () => {
        setSelHand(null); setSelFaceUp(null)
      })
    } else {
      setSelHand(selHand === i ? null : i); setSelFaceUp(null)
    }
  }

  const tapFaceUp = (i: number) => {
    if (me?.ready) return
    if (selHand !== null) {
      socket.emit('swap-cards', { handIndex: selHand, faceUpIndex: i }, () => {
        setSelHand(null); setSelFaceUp(null)
      })
    } else {
      setSelFaceUp(selFaceUp === i ? null : i); setSelHand(null)
    }
  }

  const readyCount = gameState.players.filter((p: any) => p.ready).length

  return (
    <div className="h-[100dvh] flex flex-col items-center justify-between py-6 px-4">
      {/* Header */}
      <div className="text-center space-y-2 flex-shrink-0">
        <h2 className="text-xl font-bold">Karten tauschen</h2>
        <p className="text-xs text-white/35">
          Tippe eine Hand- und eine offene Karte zum Tauschen
        </p>
        <div className="flex justify-center gap-1">
          {gameState.players.map((p: any) => (
            <div key={p.id} className={`w-2 h-2 rounded-full transition-colors ${p.ready ? 'bg-green-400' : 'bg-white/15'}`} />
          ))}
        </div>
      </div>

      {/* Verdeckte */}
      <div className="space-y-2 text-center flex-shrink-0">
        <p className="text-[9px] text-white/20 uppercase tracking-[2px] font-semibold">Verdeckt</p>
        <div className="flex gap-3 justify-center">
          {gameState.myFaceDown.map((_: any, i: number) => (
            <CardComponent key={i} faceDown />
          ))}
        </div>
      </div>

      {/* Offene */}
      <div className="space-y-2 text-center flex-shrink-0">
        <p className="text-[9px] text-white/20 uppercase tracking-[2px] font-semibold">Offen</p>
        <div className="flex gap-3 justify-center">
          {gameState.myFaceUp.map((card: any, i: number) => (
            <CardComponent
              key={card.id}
              card={card}
              selected={selFaceUp === i}
              playable={!me?.ready}
              onClick={() => tapFaceUp(i)}
            />
          ))}
        </div>
      </div>

      {/* Hand */}
      <div className="space-y-2 text-center w-full flex-shrink-0">
        <p className="text-[9px] text-white/20 uppercase tracking-[2px] font-semibold">Deine Hand</p>
        <div className="hand-area">
          {gameState.myHand.map((card: any, i: number) => (
            <CardComponent
              key={card.id}
              card={card}
              selected={selHand === i}
              playable={!me?.ready}
              onClick={() => tapHand(i)}
            />
          ))}
        </div>
      </div>

      {/* Ready */}
      <button
        className={`btn w-full max-w-xs flex-shrink-0 ${me?.ready ? 'btn-glass' : 'btn-gold'}`}
        onClick={() => socket.emit('player-ready')}
        disabled={me?.ready}
      >
        {me?.ready ? `\u2713 Bereit (${readyCount}/${gameState.players.length})` : 'Bereit!'}
      </button>
    </div>
  )
}
