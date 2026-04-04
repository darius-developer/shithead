'use client'

import { useState, useEffect, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import GameBoard from '@/components/GameBoard'
import Lobby from '@/components/Lobby'
import SwapPhase from '@/components/SwapPhase'
import GameOver from '@/components/GameOver'

interface ClientGameState {
  code: string
  hostId: string
  phase: string
  players: any[]
  myHand: any[]
  myFaceUp: any[]
  myFaceDown: any[]
  discardPile: any[]
  drawPileCount: number
  currentPlayerIndex: number
  direction: number
  lastAction: string
  shithead: string | null
  burnAnimation: boolean
  myIndex: number
}

export default function Home() {
  const [socket, setSocket] = useState<Socket | null>(null)
  const [screen, setScreen] = useState<'menu' | 'game'>('menu')
  const [gameState, setGameState] = useState<ClientGameState | null>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [playerName, setPlayerName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [lastAction, setLastAction] = useState('')

  useEffect(() => {
    const saved = localStorage.getItem('shithead-name')
    if (saved) setPlayerName(saved)

    // Check for ?code= in URL (share link)
    const params = new URLSearchParams(window.location.search)
    const codeParam = params.get('code')
    if (codeParam) {
      setJoinCode(codeParam.toUpperCase())
      // Clean URL
      window.history.replaceState({}, '', '/')
    }
  }, [])

  const connect = useCallback(() => {
    if (socket?.connected) return socket

    const s = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    })

    s.on('connect', () => {
      console.log('Connected to server')
    })

    s.on('game-state', (state: ClientGameState) => {
      setGameState(prev => {
        if (prev && state.lastAction !== prev.lastAction && state.phase === 'playing') {
          setToast(state.lastAction)
          setTimeout(() => setToast(null), 1500)
        }
        return state
      })
      setScreen('game')
    })

    s.on('kicked', () => {
      setScreen('menu')
      setGameState(null)
      setError('Du wurdest gekickt')
    })

    s.on('disconnect', () => {
      console.log('Disconnected')
    })

    s.on('connect_error', () => {
      setError('Verbindungsfehler')
      setConnecting(false)
    })

    setSocket(s)
    return s
  }, [socket])

  const createGame = () => {
    if (!playerName.trim()) {
      setError('Name eingeben!')
      return
    }
    setError('')
    setConnecting(true)
    localStorage.setItem('shithead-name', playerName.trim())

    const s = connect()
    const doCreate = () => {
      s.emit('create-game', { playerName: playerName.trim() }, (res: any) => {
        setConnecting(false)
        if (res.success) {
          setPlayerId(res.playerId)
          localStorage.setItem('shithead-gameCode', res.code)
          localStorage.setItem('shithead-playerId', res.playerId)
        } else {
          setError(res.error || 'Fehler beim Erstellen')
        }
      })
    }

    if (s.connected) {
      doCreate()
    } else {
      s.once('connect', doCreate)
    }
  }

  const joinGame = () => {
    if (!playerName.trim()) {
      setError('Name eingeben!')
      return
    }
    if (!joinCode.trim()) {
      setError('Code eingeben!')
      return
    }
    setError('')
    setConnecting(true)
    localStorage.setItem('shithead-name', playerName.trim())

    const s = connect()
    const doJoin = () => {
      s.emit('join-game', {
        code: joinCode.trim().toUpperCase(),
        playerName: playerName.trim()
      }, (res: any) => {
        setConnecting(false)
        if (res.success) {
          setPlayerId(res.playerId)
          localStorage.setItem('shithead-gameCode', res.code)
          localStorage.setItem('shithead-playerId', res.playerId)
        } else {
          setError(res.error || 'Fehler beim Beitreten')
        }
      })
    }

    if (s.connected) {
      doJoin()
    } else {
      s.once('connect', doJoin)
    }
  }

  const leaveGame = () => {
    setScreen('menu')
    setGameState(null)
    localStorage.removeItem('shithead-gameCode')
    localStorage.removeItem('shithead-playerId')
    socket?.disconnect()
    setSocket(null)
  }

  if (screen === 'menu' || !gameState) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6" style={{ height: '100dvh' }}>
        <div className="w-full max-w-sm space-y-8">
          {/* Logo */}
          <div className="text-center space-y-2">
            <div className="text-6xl">💩</div>
            <h1 className="text-3xl font-black tracking-tight">SHITHEAD</h1>
            <p className="text-sm text-white/50">Das Kartenspiel · 2-3-10</p>
          </div>

          {/* Name */}
          <div>
            <input
              type="text"
              className="game-input"
              placeholder="Dein Name"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              maxLength={15}
              autoComplete="off"
              style={{ letterSpacing: 'normal' }}
            />
          </div>

          {/* Create */}
          <button
            className="btn-primary w-full"
            onClick={createGame}
            disabled={connecting}
          >
            {connecting ? 'Verbinde...' : 'Neues Spiel erstellen'}
          </button>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-xs text-white/30 uppercase tracking-widest">oder</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {/* Join */}
          <div className="space-y-3">
            <input
              type="text"
              className="game-input uppercase"
              placeholder="Spielcode"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              maxLength={5}
              autoComplete="off"
            />
            <button
              className="btn-secondary w-full"
              onClick={joinGame}
              disabled={connecting}
            >
              Spiel beitreten
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="text-center text-red-400 text-sm animate-fade-in">
              {error}
            </div>
          )}

          {/* Rules hint */}
          <div className="text-center text-[11px] text-white/25 space-y-1 pt-4">
            <p>2 = Reset · 3 = Unsichtbar · 10 = Burn 🔥</p>
            <p>4 gleiche = Burn · Letzter = Shithead 💩</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col" style={{ height: '100dvh' }}>
      {/* Toast */}
      {toast && <div className="action-toast">{toast}</div>}

      {gameState.phase === 'lobby' && (
        <Lobby
          gameState={gameState}
          playerId={playerId!}
          socket={socket!}
          onLeave={leaveGame}
        />
      )}

      {gameState.phase === 'swapping' && (
        <SwapPhase
          gameState={gameState}
          playerId={playerId!}
          socket={socket!}
        />
      )}

      {gameState.phase === 'playing' && (
        <GameBoard
          gameState={gameState}
          playerId={playerId!}
          socket={socket!}
        />
      )}

      {gameState.phase === 'finished' && (
        <GameOver
          gameState={gameState}
          playerId={playerId!}
          socket={socket!}
          onLeave={leaveGame}
        />
      )}
    </div>
  )
}
