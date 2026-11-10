'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'motion/react'
import GameBoard from '@/components/GameBoard'
import Lobby from '@/components/Lobby'
import SwapPhase from '@/components/SwapPhase'
import GameOver from '@/components/GameOver'
import Card from '@/components/Card'
import { Sheet, RulesContent, SettingsContent, SpecialCardsRow, IconSettings } from '@/components/ui'
import { play, unlockAudio, vibrate } from '@/lib/feedback'

export default function Home() {
  const socketRef = useRef<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [screen, setScreen] = useState<'menu' | 'game'>('menu')
  const [gameState, setGameState] = useState<any>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [playerName, setPlayerName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [sheet, setSheet] = useState<null | 'settings' | 'rules'>(null)

  // Init socket once on mount
  useEffect(() => {
    const saved = localStorage.getItem('sh-name')
    if (saved) setPlayerName(saved)
    const params = new URLSearchParams(window.location.search)
    const codeParam = params.get('code')
    if (codeParam) {
      setJoinCode(codeParam.toUpperCase())
      window.history.replaceState({}, '', '/')
    }

    const s = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      autoConnect: true,
    })

    s.on('connect', () => {
      setConnected(true)

      // Auto-rejoin if we were in a game
      const savedCode = localStorage.getItem('sh-code')
      const savedPid = localStorage.getItem('sh-pid')
      if (savedCode && savedPid) {
        s.emit('rejoin-game', { code: savedCode, savedPlayerId: savedPid }, (res: any) => {
          if (res.success) {
            setPlayerId(savedPid)
          } else {
            // Game no longer exists, clean up
            localStorage.removeItem('sh-code')
            localStorage.removeItem('sh-pid')
          }
        })
      }
    })

    s.on('disconnect', () => setConnected(false))

    s.on('game-state', (state: any) => {
      setGameState(state)
      setScreen('game')
    })

    s.on('kicked', () => {
      setScreen('menu')
      setGameState(null)
      setPlayerId(null)
      setError('Du wurdest aus dem Spiel entfernt')
    })

    s.on('connect_error', () => setConnecting(false))

    socketRef.current = s

    // Browsers only allow audio after a user gesture
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })

    return () => {
      window.removeEventListener('pointerdown', unlock)
      s.disconnect()
      socketRef.current = null
    }
  }, [])

  useGameFeedback(gameState)

  const emitWithRetry = useCallback((event: string, data: any, cb: (res: any) => void) => {
    const s = socketRef.current
    if (!s) return cb({ success: false, error: 'Kein Socket' })

    if (s.connected) {
      s.emit(event, data, cb)
    } else {
      // Wait for connection
      const timeout = setTimeout(() => {
        s.off('connect', onConnect)
        cb({ success: false, error: 'Verbindung fehlgeschlagen' })
      }, 5000)

      const onConnect = () => {
        clearTimeout(timeout)
        s.emit(event, data, cb)
      }
      s.once('connect', onConnect)
    }
  }, [])

  const createGame = () => {
    const name = playerName.trim()
    if (!name) return setError('Gib zuerst deinen Namen ein')
    setError('')
    setConnecting(true)
    localStorage.setItem('sh-name', name)

    emitWithRetry('create-game', { playerName: name }, (res: any) => {
      setConnecting(false)
      if (res.success) {
        setPlayerId(res.playerId)
        localStorage.setItem('sh-code', res.code)
        localStorage.setItem('sh-pid', res.playerId)
      } else {
        setError(res.error || 'Fehler beim Erstellen')
      }
    })
  }

  const joinGame = () => {
    const name = playerName.trim()
    const code = joinCode.trim().toUpperCase()
    if (!name) return setError('Gib zuerst deinen Namen ein')
    if (!code) return setError('Gib den Spielcode ein')
    setError('')
    setConnecting(true)
    localStorage.setItem('sh-name', name)

    emitWithRetry('join-game', { code, playerName: name }, (res: any) => {
      setConnecting(false)
      if (res.success) {
        setPlayerId(res.playerId)
        localStorage.setItem('sh-code', res.code)
        localStorage.setItem('sh-pid', res.playerId)
      } else {
        setError(res.error || 'Fehler beim Beitreten')
      }
    })
  }

  const leaveGame = () => {
    setSheet(null)
    setScreen('menu')
    setGameState(null)
    setPlayerId(null)
    localStorage.removeItem('sh-code')
    localStorage.removeItem('sh-pid')
    // Reconnect fresh socket
    const s = socketRef.current
    if (s) {
      s.disconnect()
      s.connect()
    }
  }

  const socket = socketRef.current
  const inGame = screen === 'game' && gameState && socket
  const phaseKey = inGame ? gameState.phase : 'menu'

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            key={phaseKey}
            className="h-[100dvh] flex flex-col relative z-[1]"
            initial={{ opacity: 0, scale: .985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: .985 }}
            transition={{ duration: .22 }}
          >
            {!inGame && (
              <Menu
                connected={connected}
                playerName={playerName} setPlayerName={setPlayerName}
                joinCode={joinCode} setJoinCode={setJoinCode}
                connecting={connecting} error={error}
                onCreate={createGame} onJoin={joinGame}
                onSettings={() => setSheet('settings')} onRules={() => setSheet('rules')}
              />
            )}
            {inGame && gameState.phase === 'lobby' && <Lobby gameState={gameState} playerId={playerId!} socket={socket} onLeave={leaveGame} onRules={() => setSheet('rules')} />}
            {inGame && gameState.phase === 'swapping' && <SwapPhase gameState={gameState} playerId={playerId!} socket={socket} />}
            {inGame && gameState.phase === 'playing' && <GameBoard gameState={gameState} playerId={playerId!} socket={socket} connected={connected} onMenu={() => setSheet('settings')} />}
            {inGame && gameState.phase === 'finished' && <GameOver gameState={gameState} playerId={playerId!} socket={socket} onLeave={leaveGame} />}
          </motion.main>
        </AnimatePresence>
      </LayoutGroup>

      <Sheet open={sheet === 'settings'} onClose={() => setSheet(null)} title="Einstellungen">
        <SettingsContent onRules={() => setSheet('rules')} onLeave={inGame ? leaveGame : undefined} />
      </Sheet>
      <Sheet open={sheet === 'rules'} onClose={() => setSheet(null)} title="Spielregeln">
        <RulesContent />
      </Sheet>
    </MotionConfig>
  )
}

/** Sounds and vibration derived from state changes, so they also fire for other players' moves. */
function useGameFeedback(state: any) {
  const prev = useRef<any>(null)
  useEffect(() => {
    const p = prev.current
    prev.current = state
    if (!state || !p) return
    if (state.phase !== p.phase) {
      if (state.phase === 'swapping') play('deal')
      if (state.phase === 'finished') {
        const me = state.players[state.myIndex]
        if (me && me.id === state.shithead) { play('lose'); vibrate([60, 60, 60]) } else play('win')
      }
      if (state.phase === 'playing' && state.currentPlayerIndex === state.myIndex) { play('turn'); vibrate([30, 40, 30]) }
      return
    }
    if (state.phase !== 'playing') return
    if (state.burnAnimation && !p.burnAnimation) { play('burn'); vibrate([40, 30, 90]) }
    else if (state.lastAction !== p.lastAction && /nimmt/.test(state.lastAction)) play('pickup')
    else if (state.discardPileCount > p.discardPileCount) play('play')
    if (state.currentPlayerIndex === state.myIndex && p.currentPlayerIndex !== p.myIndex) {
      setTimeout(() => play('turn'), 180)
      vibrate([30, 40, 30])
    }
  }, [state])
}

function Menu(props: {
  connected: boolean
  playerName: string; setPlayerName: (v: string) => void
  joinCode: string; setJoinCode: (v: string) => void
  connecting: boolean; error: string
  onCreate: () => void; onJoin: () => void
  onSettings: () => void; onRules: () => void
}) {
  const { connected, playerName, setPlayerName, joinCode, setJoinCode, connecting, error } = props
  const fan = [
    { id: 'logo-a', rank: '10', suit: 'hearts', rot: -16, x: -34 },
    { id: 'logo-b', rank: 'A', suit: 'spades', rot: 0, x: 0 },
    { id: 'logo-c', rank: '2', suit: 'diamonds', rot: 16, x: 34 },
  ]
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="min-h-full flex flex-col items-center justify-center px-6 py-8" style={{ paddingTop: 'max(32px, var(--safe-t))' }}>
        <button className="icon-btn fixed right-4 top-4 z-10" style={{ top: 'max(16px, var(--safe-t))' }} onClick={props.onSettings} aria-label="Einstellungen">
          <IconSettings />
        </button>

        <div className="w-full max-w-[400px] flex flex-col gap-7">
          <div className="flex flex-col items-center gap-5">
            <div className="relative h-[124px] w-[180px]">
              {fan.map((c, i) => (
                <motion.div
                  key={c.id}
                  className="absolute left-1/2 top-0"
                  style={{ marginLeft: -36 }}
                  initial={{ y: 60, opacity: 0, rotate: 0, x: 0 }}
                  animate={{ y: i === 1 ? -6 : 4, opacity: 1, rotate: c.rot, x: c.x }}
                  transition={{ type: 'spring', stiffness: 220, damping: 18, delay: .08 * i }}
                >
                  <Card card={{ id: c.id, rank: c.rank, suit: c.suit as any, value: 0 }} w="72px" style={{ cursor: 'default' }} />
                </motion.div>
              ))}
            </div>
            <div className="text-center">
              <h1 className="wordmark text-[52px] leading-none">SHITHEAD</h1>
              <p className="label mt-3">Das Kartenspiel für die Runde</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <input
              data-testid="name"
              type="text"
              className="field text-center"
              placeholder="Dein Name"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && props.onCreate()}
              maxLength={12}
              autoComplete="off"
              enterKeyHint="go"
            />
            <button data-testid="create" className="btn btn-gold w-full text-[17px]" onClick={props.onCreate} disabled={connecting}>
              {connecting ? 'Verbinde …' : 'Neues Spiel starten'}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="label">oder mit Code beitreten</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <div className="flex gap-2">
            <input
              data-testid="join-code"
              type="text"
              inputMode="text"
              className="field flex-1 text-center uppercase tracking-[.4em] font-display font-extrabold"
              placeholder="CODE"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              onKeyDown={e => e.key === 'Enter' && props.onJoin()}
              maxLength={5}
              autoComplete="off"
              autoCapitalize="characters"
              enterKeyHint="go"
            />
            <button data-testid="join" className="btn btn-ghost px-6" onClick={props.onJoin} disabled={connecting}>
              Beitreten
            </button>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="text-center text-[15px] font-semibold text-[color:var(--danger)]"
                role="alert"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <button className="panel p-4 pt-5 flex flex-col gap-3 items-center" onClick={props.onRules}>
            <SpecialCardsRow w="40px" />
            <span className="text-[13px] text-[color:var(--faint)]">Sonderkarten · alle Regeln antippen</span>
          </button>

          <div className="flex items-center justify-center gap-2 text-[12px] text-[color:var(--faint)]">
            <span className={`inline-block w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
            {connected ? 'Verbunden' : 'Verbinde …'}
          </div>
        </div>
      </div>
    </div>
  )
}
