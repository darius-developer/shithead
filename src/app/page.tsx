'use client'

import { useState, useEffect, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import GameBoard from '@/components/GameBoard'
import Lobby from '@/components/Lobby'
import SwapPhase from '@/components/SwapPhase'
import GameOver from '@/components/GameOver'

export default function Home() {
  const [socket, setSocket] = useState<Socket | null>(null)
  const [screen, setScreen] = useState<'menu' | 'game'>('menu')
  const [gameState, setGameState] = useState<any>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [playerName, setPlayerName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    const saved = localStorage.getItem('sh-name')
    if (saved) setPlayerName(saved)
    const params = new URLSearchParams(window.location.search)
    const codeParam = params.get('code')
    if (codeParam) {
      setJoinCode(codeParam.toUpperCase())
      window.history.replaceState({}, '', '/')
    }
  }, [])

  const connect = useCallback(() => {
    if (socket?.connected) return socket
    const s = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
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
      setScreen('menu'); setGameState(null); setError('Du wurdest gekickt')
    })
    s.on('connect_error', () => {
      setError('Verbindungsfehler'); setConnecting(false)
    })
    setSocket(s)
    return s
  }, [socket])

  const doAction = (event: string, data: any) => {
    setError(''); setConnecting(true)
    localStorage.setItem('sh-name', playerName.trim())
    const s = connect()
    const exec = () => {
      s.emit(event, data, (res: any) => {
        setConnecting(false)
        if (res.success) {
          setPlayerId(res.playerId)
          localStorage.setItem('sh-code', res.code)
          localStorage.setItem('sh-pid', res.playerId)
        } else {
          setError(res.error || 'Fehler')
        }
      })
    }
    s.connected ? exec() : s.once('connect', exec)
  }

  const createGame = () => {
    if (!playerName.trim()) return setError('Name eingeben!')
    doAction('create-game', { playerName: playerName.trim() })
  }

  const joinGame = () => {
    if (!playerName.trim()) return setError('Name eingeben!')
    if (!joinCode.trim()) return setError('Code eingeben!')
    doAction('join-game', { code: joinCode.trim().toUpperCase(), playerName: playerName.trim() })
  }

  const leaveGame = () => {
    setScreen('menu'); setGameState(null)
    localStorage.removeItem('sh-code'); localStorage.removeItem('sh-pid')
    socket?.disconnect(); setSocket(null)
  }

  // MENU SCREEN
  if (screen === 'menu' || !gameState) {
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-[340px] space-y-7">
          {/* Logo */}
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

          {/* Rules mini */}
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
      {gameState.phase === 'lobby' && <Lobby gameState={gameState} playerId={playerId!} socket={socket!} onLeave={leaveGame} />}
      {gameState.phase === 'swapping' && <SwapPhase gameState={gameState} playerId={playerId!} socket={socket!} />}
      {gameState.phase === 'playing' && <GameBoard gameState={gameState} playerId={playerId!} socket={socket!} />}
      {gameState.phase === 'finished' && <GameOver gameState={gameState} playerId={playerId!} socket={socket!} onLeave={leaveGame} />}
    </div>
  )
}
