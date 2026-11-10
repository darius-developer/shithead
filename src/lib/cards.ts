// Shared card helpers for the UI. Rules mirror server.js (the server stays the source of truth).

export interface CardData {
  id: string
  suit: 'hearts' | 'diamonds' | 'clubs' | 'spades'
  rank: string
  value: number
}

export const SUIT_SYMBOL: Record<string, string> = {
  hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠',
}

export const isRed = (suit: string) => suit === 'hearts' || suit === 'diamonds'

export type Special = { key: string; label: string; short: string; color: string }

export const SPECIALS: Record<string, Special> = {
  '2': { key: 'reset', label: 'Reset', short: 'RESET', color: 'var(--sp-reset)' },
  '7': { key: 'limbo', label: 'Höchstens 7', short: '≤ 7', color: 'var(--sp-limbo)' },
  '8': { key: 'ghost', label: 'Geist', short: 'GEIST', color: 'var(--sp-ghost)' },
  '10': { key: 'burn', label: 'Burn', short: 'BURN', color: 'var(--sp-burn)' },
}

export function topCard(pile: CardData[]): CardData | null {
  for (let i = pile.length - 1; i >= 0; i--) {
    if (pile[i].rank !== '8') return pile[i]
  }
  return null
}

export function canPlay(card: CardData, pile: CardData[]): boolean {
  if (card.rank === '2' || card.rank === '10' || card.rank === '8') return true
  const top = topCard(pile)
  if (!top) return true
  if (top.rank === '7') return card.value <= 7
  return card.value >= top.value
}

const RANK_NAME: Record<number, string> = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' }
export const rankName = (value: number, rank: string) => RANK_NAME[value] || rank

/** Short plain-language hint what may be played next. */
export function ruleHint(pile: CardData[]): { text: string; tone: 'free' | 'limbo' | 'min' } {
  const top = topCard(pile)
  if (!top || top.rank === '2') return { text: 'Alles erlaubt', tone: 'free' }
  if (top.rank === '7') return { text: 'Höchstens 7', tone: 'limbo' }
  return { text: `${rankName(top.value, top.rank)} oder höher`, tone: 'min' }
}

/** Stable pseudo-random number in [-1, 1] derived from an id. */
export function jitter(id: string, salt = 0): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 2001) / 1000 - 1
}

const AVATAR_HUES = [12, 38, 160, 200, 262, 320, 95, 280]
export function avatarHue(id: string): number {
  return AVATAR_HUES[Math.abs(Math.round(jitter(id, 7) * 1000)) % AVATAR_HUES.length]
}
