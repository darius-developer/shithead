import { GameEngine } from './GameEngine'

class GameManager {
  private games: Map<string, GameEngine> = new Map()
  private playerToGame: Map<string, string> = new Map()

  createGame(hostId: string, hostName: string): GameEngine {
    const game = new GameEngine(hostId, hostName)
    this.games.set(game.state.code, game)
    this.playerToGame.set(hostId, game.state.code)
    return game
  }

  getGame(code: string): GameEngine | undefined {
    return this.games.get(code.toUpperCase())
  }

  getPlayerGame(playerId: string): GameEngine | undefined {
    const code = this.playerToGame.get(playerId)
    if (!code) return undefined
    return this.games.get(code)
  }

  joinGame(code: string, playerId: string, playerName: string): GameEngine | null {
    const game = this.games.get(code.toUpperCase())
    if (!game) return null
    if (!game.addPlayer(playerId, playerName)) return null
    this.playerToGame.set(playerId, code.toUpperCase())
    return game
  }

  leaveGame(playerId: string): void {
    const code = this.playerToGame.get(playerId)
    if (!code) return
    const game = this.games.get(code)
    if (!game) return

    game.removePlayer(playerId)
    this.playerToGame.delete(playerId)

    // If host left in lobby, or no connected players, clean up
    if (game.state.phase === 'lobby') {
      if (game.state.players.length === 0) {
        this.games.delete(code)
      } else if (playerId === game.state.hostId) {
        game.state.hostId = game.state.players[0].id
      }
    }
  }

  cleanupStaleGames(): void {
    const now = Date.now()
    for (const [code, game] of this.games) {
      const allDisconnected = game.state.players.every(p => !p.connected)
      if (allDisconnected) {
        this.games.delete(code)
        for (const player of game.state.players) {
          this.playerToGame.delete(player.id)
        }
      }
    }
  }
}

export const gameManager = new GameManager()
