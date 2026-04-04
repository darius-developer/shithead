'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import GameBoard from '@/components/GameBoard'
import Lobby from '@/components/Lobby'
import SwapPhase from '@/components/SwapPhase'
import GameOver from '@/components/GameOver'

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
  const [toast, setToast] = useState<string | null>(null)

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
      console.log('[SH] connected', s.id)
      setConnected(true)

      // Auto-rejoin if we were in a game
      const savedCode = localStorage.getItem('sh-code')
      const savedPid = localStorage.getItem('sh-pid')
      if (savedCode && savedPid) {
        console.log('[SH] auto-rejoin', savedCode, savedPid)
        s.emit('rejoin-game', { code: savedCode, savedPlayerId: savedPid }, (res: any) => {
          console.log('[SH] rejoin result', res)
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

    s.on('disconnect', () => {
      console.log('[SH] disconnected')
      setConnected(false)
    })

    s.on('game-state', (state: any) => {
      setGameState((prev: any) => {
        if (prev && state.lastAction !== prev.lastAction && state.phase === 'playing') {
          setToast(state.lastAction)
          setTimeout(() => setToast(null), 1600)
        }
        return state
      })
      setScreen('game')
    })

    s.on('kicked', () => {
      setScreen('menu')
      setGameState(null)
      setPlayerId(null)
      setError('Du wurdest gekickt')
    })

    s.on('connect_error', (err) => {
      console.log('[SH] connect_error', err.message)
      setConnecting(false)
    })

    socketRef.current = s

    return () => {
      s.disconnect()
      socketRef.current = null
    }
  }, [])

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
    if (!name) return setError('Name eingeben!')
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
    if (!name) return setError('Name eingeben!')
    if (!code) return setError('Code eingeben!')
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

  // MENU SCREEN
  if (screen === 'menu' || !gameState) {
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-[340px] space-y-7">
          <div className="text-center space-y-3">
            <div className="text-7xl bounce-in">💩</div>
            <h1 className="text-4xl font-black tracking-tight glow-text">SHITHEAD</h1>
            <p className="text-[13px] text-white/35 font-medium tracking-wide">Das Kartenspiel</p>
          </div>

          <div>
            <input
              type="text"
              className="input"
              placeholder="Dein Name"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              maxLength={12}
              autoComplete="off"
              style={{ letterSpacing: '1px' }}
            />
          </div>

          <button className="btn btn-gold w-full" onClick={createGame} disabled={connecting}>
            {connecting ? 'Verbinde...' : 'Neues Spiel'}
          </button>

          <div className="divider">
            <span className="text-[10px] text-white/20 uppercase tracking-[3px] font-semibold">oder beitreten</span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              className="input flex-1 uppercase tracking-[4px]"
              placeholder="CODE"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              maxLength={5}
              autoComplete="off"
            />
            <button className="btn btn-glass px-6" onClick={joinGame} disabled={connecting}>
              Join
            </button>
          </div>

          {error && (
            <div className="text-center text-red-400 text-sm fade-in font-medium">{error}</div>
          )}

          {/* Connection indicator */}
          <div className="text-center">
            <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 ${connected ? 'bg-green-400' : 'bg-red-400'}`} />
            <span className="text-[10px] text-white/20">{connected ? 'Verbunden' : 'Verbinde...'}</span>
          </div>

          <div className="glass-dark p-4 space-y-1.5 text-[11px] text-white/30 text-center leading-relaxed">
            <div className="flex justify-center gap-4 text-white/40 font-semibold">
              <span className="text-blue-400">2 Reset</span>
              <span className="text-orange-400">7 Limbo</span>
              <span className="text-purple-400">8 Ghost</span>
              <span className="text-red-400">10 Burn</span>
            </div>
            <p>4 gleiche = Burn &middot; Letzter = Shithead</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-[100dvh] flex flex-col">
      {toast && <div className="toast">{toast}</div>}
      {gameState.phase === 'lobby' && socket && <Lobby gameState={gameState} playerId={playerId!} socket={socket} onLeave={leaveGame} />}
      {gameState.phase === 'swapping' && socket && <SwapPhase gameState={gameState} playerId={playerId!} socket={socket} />}
      {gameState.phase === 'playing' && socket && <GameBoard gameState={gameState} playerId={playerId!} socket={socket} />}
      {gameState.phase === 'finished' && socket && <GameOver gameState={gameState} playerId={playerId!} socket={socket} onLeave={leaveGame} />}
    </div>
  )
}
