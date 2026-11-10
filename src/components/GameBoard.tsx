'use client'

import { useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import { Socket } from 'socket.io-client'
import { AnimatePresence, motion, PanInfo, Variants } from 'motion/react'
import CardComponent from './Card'
import { Avatar, Sheet, IconMenu, IconStack } from './ui'
import { CardData, canPlay as canPlayOn, ruleHint, jitter, SUIT_SYMBOL, isRed, rankName } from '@/lib/cards'
import { play as sfx, vibrate } from '@/lib/feedback'

interface Props {
  gameState: any
  playerId: string
  socket: Socket
  connected: boolean
  onMenu: () => void
}

type Source = 'hand' | 'faceUp' | 'faceDown' | null

// Screen positions of opponent seats, the draw pile and the hand, used as flight origins/targets.
const anchors = new Map<string, HTMLElement>()
const register = (key: string) => (el: HTMLElement | null) => { if (el) anchors.set(key, el); else anchors.delete(key) }

function offsetBetween(fromKey: string, to: HTMLElement | null) {
  const a = anchors.get(fromKey)
  if (!a || !to) return null
  const r1 = a.getBoundingClientRect()
  const r2 = to.getBoundingClientRect()
  return { x: r1.left + r1.width / 2 - (r2.left + r2.width / 2), y: r1.top + r1.height / 2 - (r2.top + r2.height / 2) }
}

const spring = { type: 'spring' as const, stiffness: 520, damping: 38, mass: .8 }

export default function GameBoard({ gameState, playerId, socket, connected, onMenu }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [shakeId, setShakeId] = useState<string | null>(null)
  const [showPile, setShowPile] = useState(false)
  const pileRef = useRef<HTMLDivElement>(null)
  const handRef = useRef<HTMLDivElement>(null)

  const myIdx = gameState.myIndex
  const isMyTurn = gameState.currentPlayerIndex === myIdx
  const current = gameState.players[gameState.currentPlayerIndex]
  const me = gameState.players[myIdx]
  const fullPile: CardData[] = gameState.fullDiscardPile || gameState.discardPile

  const mySource: Source = gameState.myHand.length > 0 ? 'hand'
    : gameState.myFaceUp.length > 0 ? 'faceUp'
    : gameState.myFaceDown.length > 0 ? 'faceDown' : null

  const canPlay = useCallback((c: CardData) => canPlayOn(c, fullPile), [fullPile])

  // ---- Track the previous state to know who acted and which cards are new ----
  const prevRef = useRef<any>(null)
  const prev = prevRef.current
  const knownIds = useMemo(() => {
    const s = new Set<string>()
    if (!prev) return s
    prev.myHand.forEach((c: any) => s.add(c.id))
    prev.myFaceUp.forEach((c: any) => s.add(c.id))
    prev.myFaceDown.forEach((c: any) => s.add(c.id))
    prev.players.forEach((p: any) => p.faceUp.forEach((c: any) => s.add(c.id)))
    ;(prev.discardPile || []).forEach((c: any) => s.add(c.id))
    return s
  }, [prev])
  const actorId: string | null = prev ? prev.players[prev.currentPlayerIndex]?.id : null
  useEffect(() => { prevRef.current = gameState })

  // Keep the pile visible while it burns (the server clears it immediately and flags burnAnimation)
  const lastPileRef = useRef<CardData[]>([])
  let displayPile: CardData[] = gameState.discardPile
  if (gameState.burnAnimation) {
    const base = lastPileRef.current.slice(-4)
    const lp = gameState.lastPlayedCard
    displayPile = lp && !base.some(c => c.id === lp.id) ? [...base, lp] : base
  }
  useEffect(() => { if (!gameState.burnAnimation) lastPileRef.current = gameState.discardPile }, [gameState.burnAnimation, gameState.discardPile])

  const pickedUpBy = /nimmt/.test(gameState.lastAction || '') && gameState.discardPileCount === 0 ? actorId : null
  const exitMode = gameState.burnAnimation || prev?.burnAnimation ? 'burn' : pickedUpBy === playerId ? 'mine' : pickedUpBy ? `seat:${pickedUpBy}` : 'fade'

  // Clear selection when it is no longer valid
  useEffect(() => {
    if (!isMyTurn) setSelected(new Set())
  }, [isMyTurn])

  const flashError = (msg: string, cardId?: string) => {
    setError(msg)
    if (cardId) { setShakeId(cardId); setTimeout(() => setShakeId(null), 400) }
    sfx('error'); vibrate(60)
    setTimeout(() => setError(''), 2200)
  }

  const emitPlay = (ids: string[], source: Source) => {
    socket.emit('play-cards', { cardIds: ids, source }, (res: any) => {
      setSelected(new Set())
      if (!res?.success) flashError(res?.error || 'Geht nicht!', ids[0])
    })
  }

  const cardsOfSource = (): CardData[] => (mySource === 'hand' ? gameState.myHand : mySource === 'faceUp' ? gameState.myFaceUp : [])

  const toggleCard = (card: CardData) => {
    if (!isMyTurn || me?.finished) return
    sfx('select')
    setSelected(prevSel => {
      const next = new Set(prevSel)
      if (next.has(card.id)) next.delete(card.id)
      else {
        const first = cardsOfSource().find(c => next.has(c.id))
        if (first && first.rank !== card.rank) next.clear()
        next.add(card.id)
      }
      return next
    })
  }

  const playBlind = (id: string) => {
    if (!isMyTurn || me?.finished) return
    emitPlay([id], 'faceDown')
  }

  const playSelected = () => {
    if (selected.size === 0 || !isMyTurn) return
    const cards = cardsOfSource().filter(c => selected.has(c.id))
    if (cards.length && !canPlay(cards[0])) return flashError('Diese Karte passt gerade nicht', cards[0].id)
    emitPlay(Array.from(selected), mySource)
  }

  // Swipe up on a card plays it (together with already selected cards of the same rank)
  const swipePlay = (card: CardData) => {
    if (!isMyTurn) return
    if (!canPlay(card)) return flashError('Diese Karte passt gerade nicht', card.id)
    const same = cardsOfSource().filter(c => selected.has(c.id) && c.rank === card.rank).map(c => c.id)
    emitPlay(Array.from(new Set([card.id, ...same])), mySource)
  }

  const selectAllOfRank = (rank: string) => {
    setSelected(new Set(cardsOfSource().filter(c => c.rank === rank).map(c => c.id)))
    sfx('select')
  }

  const pickUp = () => {
    if (!isMyTurn) return
    socket.emit('pick-up-pile', null, (res: any) => {
      setSelected(new Set())
      if (!res?.success) flashError(res?.error || 'Fehler')
    })
  }

  const sortedHand: CardData[] = useMemo(() => [...gameState.myHand].sort((a: any, b: any) => a.value - b.value || a.suit.localeCompare(b.suit)), [gameState.myHand])
  const opponents = useMemo(() => {
    // Seat order: players after me first, so the table reads clockwise
    const n = gameState.players.length
    return Array.from({ length: n - 1 }, (_, k) => gameState.players[(myIdx + 1 + k) % n])
  }, [gameState.players, myIdx])

  const hasPlayable = useMemo(() => {
    if (!isMyTurn || mySource === 'faceDown') return true
    return cardsOfSource().some(c => canPlay(c))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMyTurn, mySource, gameState.myHand, gameState.myFaceUp, canPlay])

  const selCards = cardsOfSource().filter(c => selected.has(c.id))
  const selRank = selCards[0]?.rank
  const sameRankCount = selRank ? cardsOfSource().filter(c => c.rank === selRank).length : 0
  const hint = ruleHint(fullPile)

  // Initial position for a card that appears on the pile without a previous on-screen element
  const pileEntry = (c: CardData) => {
    if (knownIds.has(c.id) || !actorId || actorId === playerId) return { scale: 1.15, opacity: 0 }
    const off = offsetBetween(`seat:${actorId}`, pileRef.current)
    return off ? { x: off.x, y: off.y, scale: .35, opacity: 0, rotate: jitter(c.id) * 40 } : { scale: 1.15, opacity: 0 }
  }
  // New hand cards fly in from the draw pile
  const handEntry = (c: CardData) => {
    if (knownIds.has(c.id) || !prev) return false
    const off = offsetBetween('draw', handRef.current)
    return off ? { x: off.x, y: off.y, scale: .7, opacity: 0 } : { y: -40, opacity: 0 }
  }

  const statusText = me?.finished ? `Platz ${me.finishOrder} – du bist raus!`
    : isMyTurn ? (mySource === 'faceDown' ? 'Du bist dran – deck blind auf!' : hasPlayable ? 'Du bist dran' : 'Nichts passt – nimm den Stapel')
    : `${current?.name} ist dran`

  return (
    <div data-testid="game-board" className="flex-1 flex flex-col min-h-0 relative" style={{ paddingTop: 'var(--safe-t)' }}>
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3 pt-2 pb-1 flex-shrink-0">
        <div className="chip font-display font-extrabold tracking-[.2em] tabular" title="Spielcode">{gameState.code}</div>
        <div className="flex-1" />
        <div className="chip tabular" title="Karten im Ziehstapel"><IconStack /> {gameState.drawPileCount}</div>
        <button className="icon-btn" onClick={onMenu} aria-label="Menü"><IconMenu /></button>
      </div>

      <AnimatePresence>
        {!connected && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="mx-3 mb-1 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[13px] font-semibold text-center py-2">
            Verbindung unterbrochen – verbinde neu …
          </motion.div>
        )}
      </AnimatePresence>

      {/* Opponents */}
      <div className="flex-shrink-0 flex justify-center items-start gap-1 px-2 pt-1">
        {opponents.map((opp: any) => (
          <Seat key={opp.id} opp={opp} active={gameState.players.indexOf(opp) === gameState.currentPlayerIndex} count={opponents.length} />
        ))}
      </div>

      {/* Table centre */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-[clamp(8px,1.6dvh,18px)] px-4">
        <div className="relative flex items-center justify-center gap-[clamp(20px,8vw,64px)]">
          {/* Draw pile */}
          <div ref={register('draw')} className="relative" style={{ width: 'calc(var(--cw-pile) * .78)', height: 'calc(var(--cw-pile) * .78 * 1.4)' }}>
            {gameState.drawPileCount > 0 ? (
              <>
                {[2, 1, 0].map(i => i < Math.min(3, gameState.drawPileCount) && (
                  <CardComponent key={i} faceDown w="calc(var(--cw-pile) * .78)" style={{ position: 'absolute', top: -i * 2, left: i * 1.5, cursor: 'default' }} />
                ))}
                <span className="absolute -bottom-2 -right-2 chip !min-h-[26px] !px-2 !text-[12px] !bg-black/60 tabular z-10">{gameState.drawPileCount}</span>
              </>
            ) : (
              <div className="slot" style={{ ['--w' as any]: 'calc(var(--cw-pile) * .78)' }}>leer</div>
            )}
          </div>

          {/* Discard pile */}
          <div
            ref={pileRef}
            className="relative"
            style={{ width: 'var(--cw-pile)', height: 'calc(var(--cw-pile) * 1.4)' }}
            onClick={() => (isMyTurn && !hasPlayable && fullPile.length > 0 ? pickUp() : fullPile.length > 0 && setShowPile(true))}
            role="button"
            aria-label="Ablagestapel"
          >
            {displayPile.length === 0 && <div className="slot absolute inset-0">Ablage</div>}
            <AnimatePresence custom={exitMode}>
              {displayPile.map((card, i) => (
                <CardComponent
                  key={card.id}
                  layoutId={card.id}
                  card={card}
                  w="var(--cw-pile)"
                  custom={exitMode}
                  initial={pileEntry(card)}
                  animate={{ x: jitter(card.id, 1) * 5, y: jitter(card.id, 2) * 5, rotate: jitter(card.id) * 11, scale: 1, opacity: 1 }}
                  exit="exit"
                  variants={pileExitVariants}
                  transition={spring}
                  style={{ position: 'absolute', top: 0, left: 0, zIndex: i }}
                />
              ))}
            </AnimatePresence>
            <AnimatePresence>{gameState.burnAnimation && <BurnFx key="burn" />}</AnimatePresence>
            {isMyTurn && !hasPlayable && fullPile.length > 0 && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="absolute inset-[-6px] z-20 rounded-[14px] border-2 border-[color:var(--danger)] bg-black/55 flex items-center justify-center text-center text-[13px] font-bold text-white"
              >
                Antippen<br />zum Aufnehmen
              </motion.div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <span className={`chip ${hint.tone === 'limbo' ? '!text-amber-200 !border-amber-400/40' : hint.tone === 'free' ? '!text-sky-200 !border-sky-400/30' : ''}`}>
            {hint.text}
          </span>
          {gameState.discardPileCount > 0 && (
            <button className="chip tabular" onClick={() => setShowPile(true)}>{gameState.discardPileCount} im Stapel</button>
          )}
        </div>

        <EventChip state={gameState} />
      </div>

      {/* My area */}
      <div className="flex-shrink-0 flex flex-col items-center gap-2" style={{ paddingBottom: 'max(12px, var(--safe-b))' }}>
        <AnimatePresence mode="popLayout">
          <motion.div
            key={statusText}
            {...(isMyTurn && !me?.finished ? { 'data-testid': 'my-turn' } : {})}
            initial={{ opacity: 0, y: 8, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}
            className={`px-4 py-1.5 rounded-full text-[15px] font-bold ${isMyTurn && !me?.finished ? 'text-[color:var(--gold-ink)] bg-[color:var(--gold)] shadow-[0_6px_24px_rgba(231,195,106,.45)]' : 'text-[color:var(--muted)] bg-black/25'}`}
          >
            {statusText}
          </motion.div>
        </AnimatePresence>

        <AnimatePresence>
          {error && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-[14px] font-semibold text-[color:var(--danger)]" role="alert">
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Table cards: small preview while playing from hand, interactive afterwards */}
        {(gameState.myFaceUp.length > 0 || gameState.myFaceDown.length > 0) && (
          <div className={`flex justify-center ${mySource === 'hand' ? 'gap-2' : 'gap-[clamp(10px,3vw,22px)] py-1'}`}>
            {[0, 1, 2].map(i => {
              const fd = gameState.myFaceDown[i]
              const fu = gameState.myFaceUp[i]
              if (!fd && !fu) return null
              const small = mySource === 'hand'
              const w = small ? 'calc(var(--cw-table) * .62)' : 'var(--cw-hand)'
              return (
                <div key={i} className="relative" style={{ width: w, height: `calc(${w} * 1.4 + ${small ? 6 : 12}px)` }}>
                  {fd && (
                    <CardComponent
                      layoutId={fd.id}
                      faceDown
                      w={w}
                      {...(mySource === 'faceDown' ? { 'data-testid': 'blind-card' } : {})}
                      playable={mySource === 'faceDown' && isMyTurn}
                      glow={mySource === 'faceDown' && isMyTurn}
                      onClick={mySource === 'faceDown' ? () => playBlind(fd.id) : undefined}
                      style={{ position: 'absolute', top: 0, left: 0, cursor: mySource === 'faceDown' ? 'pointer' : 'default' }}
                      transition={spring}
                    />
                  )}
                  {fu && (
                    <CardComponent
                      layoutId={fu.id}
                      card={fu}
                      w={w}
                      {...(mySource === 'faceUp' ? { 'data-testid': 'table-card', 'data-playable': String(isMyTurn && canPlay(fu)) } : {})}
                      selected={selected.has(fu.id)}
                      playable={mySource === 'faceUp' && isMyTurn && canPlay(fu)}
                      dim={mySource === 'faceUp' && isMyTurn && !canPlay(fu)}
                      animate={{ y: selected.has(fu.id) ? -12 : 0, x: shakeId === fu.id ? [0, -8, 8, -5, 5, 0] : 0 }}
                      transition={spring}
                      onClick={mySource === 'faceUp' ? () => toggleCard(fu) : undefined}
                      style={{ position: 'absolute', top: small ? 6 : 12, left: 0, cursor: mySource === 'faceUp' ? 'pointer' : 'default' }}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Hand */}
        {mySource === 'hand' && (
          <Hand
            refEl={handRef}
            cards={sortedHand}
            selected={selected}
            isMyTurn={isMyTurn}
            canPlay={canPlay}
            shakeId={shakeId}
            entry={handEntry}
            onTap={toggleCard}
            onSwipe={swipePlay}
          />
        )}

        {/* Action bar */}
        <div className="w-full max-w-[560px] px-4 flex gap-2 min-h-[52px]">
          {isMyTurn && !me?.finished && mySource !== 'faceDown' && (
            <>
              {fullPile.length > 0 && (
                <button data-testid="pickup" className={`btn ${hasPlayable ? 'btn-ghost' : 'btn-danger flex-1'}`} onClick={pickUp}>
                  Aufnehmen
                </button>
              )}
              {hasPlayable && (
                <button data-testid="play" className="btn btn-gold flex-1 text-[17px]" onClick={playSelected} disabled={selected.size === 0}>
                  {selected.size === 0 ? 'Karte wählen' : selected.size > 1 ? `${selected.size} Karten legen` : 'Legen'}
                </button>
              )}
              {sameRankCount > 1 && selected.size < sameRankCount && (
                <button className="btn btn-ghost !px-3" onClick={() => selectAllOfRank(selRank!)}>Alle {sameRankCount}×</button>
              )}
            </>
          )}
          {isMyTurn && mySource === 'faceDown' && (
            <div className="flex-1 text-center text-[14px] text-[color:var(--muted)] self-center">Tippe eine verdeckte Karte an</div>
          )}
          {!isMyTurn && !me?.finished && (
            <div className="flex-1 flex items-center justify-center gap-2 text-[14px] text-[color:var(--faint)]">
              {mySource === 'hand' ? 'Wisch eine Karte nach oben zum Legen' : 'Warte auf deinen Zug'}
            </div>
          )}
        </div>
      </div>

      <Sheet open={showPile} onClose={() => setShowPile(false)} title={`Ablagestapel · ${fullPile.length} Karten`}>
        <p className="text-[13px] text-[color:var(--faint)] mb-3">Älteste zuerst, die oberste Karte zuletzt.</p>
        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(54px, 1fr))' }}>
          {fullPile.map((card, i) => (
            <div key={card.id} className="relative flex justify-center">
              <CardComponent card={card} w="54px" style={{ cursor: 'default' }} />
              <span className="absolute -top-1 -left-1 chip !min-h-[20px] !px-1.5 !text-[10px] !bg-black/70 tabular">{i + 1}</span>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  )
}

const pileExitVariants: Variants = {
  exit: (mode: string) => {
    if (mode === 'burn') return { scale: 1.25, y: -30, opacity: 0, rotate: 0, transition: { duration: .55, ease: 'easeOut' as const } }
    if (mode === 'mine') return { opacity: 0, transition: { duration: 0 } }
    if (mode?.startsWith('seat:')) {
      const el = anchors.get(mode)
      const pile = el && document.querySelector('[aria-label="Ablagestapel"]')
      if (el && pile) {
        const a = el.getBoundingClientRect(), b = pile.getBoundingClientRect()
        return { x: a.left + a.width / 2 - (b.left + b.width / 2), y: a.top + a.height / 2 - (b.top + b.height / 2), scale: .3, opacity: 0, transition: { duration: .45, ease: [.4, 0, .2, 1] } }
      }
    }
    return { opacity: 0, scale: .9, transition: { duration: .2 } }
  },
}

function Seat({ opp, active, count }: { opp: any; active: boolean; count: number }) {
  const avatar = count <= 2 ? 48 : count <= 3 ? 44 : 38
  const mini = count >= 5 ? 'calc(var(--cw-mini) * .8)' : 'var(--cw-mini)'
  return (
    <motion.div
      ref={register(`seat:${opp.id}`)}
      layout
      className={`seat flex flex-col items-center gap-1 rounded-2xl px-1.5 py-1.5 min-w-0 transition-colors ${active ? 'bg-[rgba(231,195,106,.12)]' : ''} ${opp.finished ? 'opacity-50' : ''}`}
      style={{ flex: `0 1 ${100 / Math.max(count, 2)}%`, maxWidth: 180 }}
    >
      <div className="relative">
        <Avatar id={opp.id} name={opp.name} size={avatar} turn={active} offline={!opp.connected}>
          {opp.finished ? `#${opp.finishOrder}` : undefined}
        </Avatar>
        {opp.handCount > 0 && (
          <span className="absolute -right-2 -bottom-1 min-w-[24px] h-[24px] px-1.5 rounded-full bg-[color:var(--ivory)] text-[color:var(--ink)] text-[12px] font-extrabold flex items-center justify-center shadow tabular" title="Handkarten">
            {opp.handCount}
          </span>
        )}
      </div>
      <div className={`text-[13px] font-semibold truncate max-w-full ${active ? 'gold-text' : ''}`}>{opp.name}</div>
      {!opp.connected && <div className="text-[10px] font-bold text-[color:var(--danger)] -mt-1">offline</div>}
      {(opp.faceUp.length > 0 || opp.faceDownCount > 0) && (
        <div className={`flex ${count >= 5 ? 'gap-[2px]' : 'gap-[3px]'}`}>
          {[0, 1, 2].map(i => {
            const fu = opp.faceUp[i]
            const hasFd = i < opp.faceDownCount
            if (!fu && !hasFd) return null
            return (
               <div key={i} className="relative" style={{ width: mini, height: `calc(${mini} * 1.4 + 3px)` }}>
                {hasFd && <CardComponent faceDown w={mini} style={{ position: 'absolute', top: 0, left: 0, cursor: 'default' }} />}
                {fu && <CardComponent layoutId={fu.id} card={fu} w={mini} className="pc-mini" style={{ position: 'absolute', top: 3, left: 0, cursor: 'default' }} />}
              </div>
            )
          })}
        </div>
      )}
    </motion.div>
  )
}

function Hand({ refEl, cards, selected, isMyTurn, canPlay, shakeId, entry, onTap, onSwipe }: {
  refEl: React.RefObject<HTMLDivElement | null>
  cards: CardData[]
  selected: Set<string>
  isMyTurn: boolean
  canPlay: (c: CardData) => boolean
  shakeId: string | null
  entry: (c: CardData) => any
  onTap: (c: CardData) => void
  onSwipe: (c: CardData) => void
}) {
  const [box, setBox] = useState({ w: 360, cw: 70 })
  const dragging = useRef(false)
  useLayoutEffect(() => {
    const el = refEl.current
    if (!el) return
    const measure = () => {
      const probe = el.querySelector('.pc') as HTMLElement | null
      setBox({ w: el.clientWidth, cw: probe?.offsetWidth || 70 })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [refEl, cards.length])

  const n = cards.length
  const pad = 16
  const avail = box.w - pad * 2
  const natural = n * box.cw + (n - 1) * 8
  // Overlap cards when they do not fit; scroll only beyond 62 % overlap
  const step = n > 1 ? Math.max(box.cw * .38, Math.min(box.cw + 8, (avail - box.cw) / (n - 1))) : 0
  const overlap = natural > avail
  const arc = Math.min(4, 22 / Math.max(n, 1))
  const maxLift = overlap ? ((n - 1) / 2) * arc * .9 : 0

  return (
    <div ref={refEl} className="hand-scroll w-full max-w-[900px]" style={{ paddingTop: 18 }}>
      <div className="flex mx-auto w-max" style={{ paddingLeft: pad, paddingRight: pad, paddingBottom: 6 + maxLift + box.cw * .05 }}>
        {cards.map((card, i) => {
          const mid = (n - 1) / 2
          const sel = selected.has(card.id)
          const playable = isMyTurn && canPlay(card)
          const rot = overlap ? (i - mid) * arc : 0
          const lift = overlap ? Math.abs(i - mid) * arc * .9 : 0
          return (
            <CardComponent
              key={card.id}
              layoutId={card.id}
              data-testid="hand-card"
              data-playable={String(playable)}
              card={card}
              selected={sel}
              playable={playable}
              dim={isMyTurn && !playable}
              initial={entry(card)}
              animate={{ y: sel ? -18 : lift, rotate: rot, x: shakeId === card.id ? [0, -8, 8, -5, 5, 0] : 0, scale: 1, opacity: 1 }}
              transition={spring}
              drag={isMyTurn ? 'y' : false}
              dragSnapToOrigin
              dragElastic={.5}
              dragConstraints={{ top: -120, bottom: 0 }}
              onDragStart={() => { dragging.current = true }}
              onDragEnd={(_: any, info: PanInfo) => {
                if (info.offset.y < -55 || info.velocity.y < -600) onSwipe(card)
                setTimeout(() => { dragging.current = false }, 60)
              }}
              onClick={() => { if (!dragging.current) onTap(card) }}
              whileHover={isMyTurn ? { y: sel ? -18 : -8 } : undefined}
              style={{ marginLeft: i === 0 ? 0 : overlap ? step - box.cw : 8, zIndex: i, transformOrigin: '50% 120%' }}
            />
          )
        })}
      </div>
    </div>
  )
}

function EventChip({ state }: { state: any }) {
  const text: string = state.lastAction || ''
  const lp = /spielt|deckt/.test(text) ? state.lastPlayedCard : null
  const burn = /BURN|verbrannt/.test(text)
  const picked = state.lastPlayedPickedUp || /nimmt/.test(text)
  return (
    <div className="h-[40px] flex items-center justify-center w-full">
      <AnimatePresence mode="popLayout">
        {text && (
          <motion.div
            key={text}
            initial={{ opacity: 0, y: 10, scale: .95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: .22 }}
            className={`max-w-[92vw] flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-full border text-[13px] font-semibold
              ${burn ? 'bg-orange-500/20 border-orange-400/40 text-orange-100' : picked ? 'bg-red-500/15 border-red-400/30 text-red-100' : 'bg-black/30 border-white/10 text-[color:var(--muted)]'}`}
          >
            {lp && (
              <span className={`w-[24px] h-[32px] rounded-[5px] bg-[color:var(--ivory)] flex flex-col items-center justify-center leading-none flex-shrink-0 font-display font-extrabold text-[11px] ${isRed(lp.suit) ? 'text-[color:var(--red)]' : 'text-[color:var(--ink)]'}`}
                title={rankName(lp.value, lp.rank)}>
                <span>{lp.rank}</span><span className="text-[10px]">{SUIT_SYMBOL[lp.suit]}</span>
              </span>
            )}
            <span className="truncate">{burn && '🔥 '}{text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function BurnFx() {
  const flames = [0, 1, 2, 3, 4, 5, 6]
  return (
    <motion.div className="absolute inset-[-20%] z-30 pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .3 } }}>
      <motion.div
        className="absolute inset-[15%] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,170,60,.55), rgba(239,68,68,.15) 55%, transparent 70%)' }}
        animate={{ scale: [0.6, 1.3, 1.1], opacity: [0, 1, .8] }}
        transition={{ duration: .6 }}
      />
      {flames.map(i => (
        <motion.div
          key={i}
          className="flame"
          style={{ left: `${10 + i * 12}%` }}
          initial={{ y: 20, scaleY: .4, opacity: 0 }}
          animate={{ y: [-10, -70 - (i % 3) * 18], scaleY: [.6, 1.3, .4], opacity: [0, 1, 0] }}
          transition={{ duration: .7 + (i % 3) * .1, delay: i * .03, ease: 'easeOut' }}
        />
      ))}
    </motion.div>
  )
}
