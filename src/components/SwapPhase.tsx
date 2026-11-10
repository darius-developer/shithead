'use client'

import { useEffect, useState } from 'react'
import { Socket } from 'socket.io-client'
import { motion, AnimatePresence, useReducedMotion } from 'motion/react'
import Card from './Card'
import { Avatar } from './ui'
import { play } from '@/lib/feedback'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
}

const spring = { type: 'spring' as const, stiffness: 420, damping: 32 }

export default function SwapPhase({ gameState, playerId, socket }: Props) {
  const [selHand, setSelHand] = useState<number | null>(null)
  const [selFaceUp, setSelFaceUp] = useState<number | null>(null)
  const reduce = useReducedMotion()
  const [stage, setStage] = useState<'shuffle' | 'deal'>(reduce ? 'deal' : 'shuffle')
  const me = gameState.players.find((p: any) => p.id === playerId)

  const [dealt, setDealt] = useState(!!reduce)

  useEffect(() => {
    if (stage === 'shuffle') {
      const t = setTimeout(() => setStage('deal'), 1000)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setDealt(true), 1300)
    return () => clearTimeout(t)
  }, [stage])

  const swap = (handIndex: number, faceUpIndex: number) => {
    socket.emit('swap-cards', { handIndex, faceUpIndex }, () => {
      setSelHand(null); setSelFaceUp(null)
    })
    play('deal')
  }

  const tapHand = (i: number) => {
    if (me?.ready) return
    if (selFaceUp !== null) swap(i, selFaceUp)
    else { setSelHand(selHand === i ? null : i); setSelFaceUp(null); play('select') }
  }

  const tapFaceUp = (i: number) => {
    if (me?.ready) return
    if (selHand !== null) swap(selHand, i)
    else { setSelFaceUp(selFaceUp === i ? null : i); setSelHand(null); play('select') }
  }

  const readyCount = gameState.players.filter((p: any) => p.ready).length
  const hint = me?.ready
    ? 'Warte auf die anderen …'
    : selHand !== null ? 'Jetzt eine offene Karte antippen'
    : selFaceUp !== null ? 'Jetzt eine Handkarte antippen'
    : 'Leg deine stärksten Karten offen hin'

  const dealDelay = (i: number) => (reduce ? 0 : 0.06 * i)
  const dealFrom = dealt ? false : { y: -80, x: 0, rotate: -12, scale: .45, opacity: 0 }

  return (
    <div className="flex-1 flex flex-col items-center px-4 overflow-hidden" style={{ paddingTop: 'max(20px, var(--safe-t))', paddingBottom: 'max(16px, var(--safe-b))' }}>
      <div className="text-center flex flex-col items-center gap-3 flex-shrink-0">
        <h2 className="font-display text-[26px] font-extrabold leading-none">Karten tauschen</h2>
        <motion.p key={hint} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-[15px] text-[color:var(--muted)] min-h-[22px]">{hint}</motion.p>
        <div className="flex justify-center gap-2 flex-wrap">
          {gameState.players.map((p: any) => (
            <div key={p.id} className={`chip ${p.ready ? '!text-emerald-300 !border-emerald-400/30' : ''}`}>
              <Avatar id={p.id} name={p.name} size={20} />
              <span className="max-w-[80px] truncate">{p.name}</span>
              {p.ready && <span aria-label="bereit">✓</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 w-full flex flex-col items-center justify-center gap-[clamp(16px,4dvh,40px)] min-h-0">
        <AnimatePresence>
          {stage === 'shuffle' && <ShuffleDeck key="shuffle" />}
        </AnimatePresence>

        {stage === 'deal' && (
          <>
            <div className="flex flex-col items-center gap-2">
              <span className="label">Dein Tisch</span>
              <div className="flex gap-[clamp(10px,3vw,24px)]">
                {gameState.myFaceDown.map((fd: any, i: number) => {
                  const fu = gameState.myFaceUp[i]
                  return (
                    <div key={fd.id} className="relative" style={{ width: 'var(--cw-hand)', height: 'calc(var(--cw-hand) * 1.4 + 14px)' }}>
                      <Card
                        faceDown
                        initial={dealFrom}
                        animate={{ y: 0, x: 0, rotate: 0, scale: 1, opacity: 1 }}
                        transition={{ ...spring, delay: dealDelay(i) }}
                        style={{ position: 'absolute', top: 0, left: 0, cursor: 'default' }}
                      />
                      {fu && (
                        <Card
                          key={fu.id}
                          layoutId={fu.id}
                          data-testid="swap-table-card"
                          card={fu}
                          selected={selFaceUp === i}
                          playable={!me?.ready && selHand !== null}
                          initial={dealFrom}
                          animate={{ y: selFaceUp === i ? -10 : 0, x: 0, rotate: 0, scale: 1, opacity: 1 }}
                          transition={{ ...spring, delay: dealDelay(i + 3) }}
                          style={{ position: 'absolute', top: 14, left: 0 }}
                          onClick={() => tapFaceUp(i)}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <span className="label">Deine Hand</span>
              <div className="flex gap-[clamp(10px,3vw,24px)]">
                {gameState.myHand.map((card: any, i: number) => (
                  <Card
                    key={card.id}
                    layoutId={card.id}
                    data-testid="swap-hand-card"
                    card={card}
                    selected={selHand === i}
                    playable={!me?.ready && selFaceUp !== null}
                    initial={dealFrom}
                    animate={{ y: selHand === i ? -14 : 0, x: 0, rotate: 0, scale: 1, opacity: 1 }}
                    transition={{ ...spring, delay: dealDelay(i + 6) }}
                    onClick={() => tapHand(i)}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <button
        data-testid="ready"
        className={`btn w-full max-w-[400px] flex-shrink-0 text-[17px] ${me?.ready ? 'btn-ghost' : 'btn-gold'}`}
        onClick={() => { socket.emit('player-ready'); play('select') }}
        disabled={me?.ready || stage !== 'deal'}
      >
        {me?.ready ? `Bereit · ${readyCount} von ${gameState.players.length}` : 'Fertig, los geht’s'}
      </button>
    </div>
  )
}

/** Short riffle-shuffle animation of a deck before dealing. */
function ShuffleDeck() {
  const halves = [0, 1, 2, 3, 4, 5]
  return (
    <motion.div
      className="relative"
      style={{ width: 'var(--cw-pile)', height: 'calc(var(--cw-pile) * 1.4)' }}
      initial={{ opacity: 0, scale: .9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: .8 }}
    >
      {halves.map(i => {
        const side = i % 2 ? 1 : -1
        return (
          <motion.div
            key={i}
            className="absolute inset-0"
            animate={{ x: [0, side * 46, 0, side * 40, 0], rotate: [0, side * 8, 0, side * 6, 0], y: [-i * 1.5, -i * 1.5 - 4, -i * 1.5, -i * 1.5 - 3, -i * 1.5] }}
            transition={{ duration: .9, ease: 'easeInOut', delay: i * .02 }}
          >
            <Card faceDown w="var(--cw-pile)" style={{ cursor: 'default' }} />
          </motion.div>
        )
      })}
    </motion.div>
  )
}
