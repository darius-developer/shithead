'use client'

interface CardData {
  id: string
  suit: string
  rank: string
  value: number
}

interface CardProps {
  card?: CardData | { id: string }
  faceDown?: boolean
  selected?: boolean
  playable?: boolean
  notPlayable?: boolean
  onClick?: () => void
  style?: React.CSSProperties
  className?: string
}

const suitSymbol: Record<string, string> = {
  hearts: '\u2665', diamonds: '\u2666', clubs: '\u2663', spades: '\u2660',
}
const suitColor: Record<string, string> = {
  hearts: 'suit-red', diamonds: 'suit-red', clubs: 'suit-black', spades: 'suit-black',
}

// Special card badge
function getSpecial(rank: string): string | null {
  if (rank === '2') return 'RESET'
  if (rank === '7') return '\u22647'
  if (rank === '8') return 'GHOST'
  if (rank === '10') return 'BURN'
  return null
}

export default function Card({ card, faceDown, selected, playable, notPlayable, onClick, style, className = '' }: CardProps) {
  if (faceDown || !card || !('suit' in card)) {
    return (
      <div
        className={`card card-back ${className}`}
        onClick={onClick}
        style={style}
      />
    )
  }

  const c = card as CardData
  const color = suitColor[c.suit]
  const sym = suitSymbol[c.suit]
  const special = getSpecial(c.rank)

  return (
    <div
      className={`card card-front ${selected ? 'selected' : ''} ${playable ? 'playable' : ''} ${notPlayable ? 'not-playable' : ''} ${className}`}
      onClick={onClick}
      style={style}
    >
      {/* Corner top-left */}
      <div className={`card-corner card-corner-tl ${color}`}>
        <span>{c.rank}</span>
        <span style={{ fontSize: '7px', lineHeight: 1 }}>{sym}</span>
      </div>
      {/* Corner bottom-right */}
      <div className={`card-corner card-corner-br ${color}`}>
        <span>{c.rank}</span>
        <span style={{ fontSize: '7px', lineHeight: 1 }}>{sym}</span>
      </div>
      {/* Center */}
      <div className={`card-suit-big ${color}`}>{sym}</div>
      <div className={`card-rank ${color}`}>{c.rank}</div>
      {/* Special badge */}
      {special && (
        <div style={{
          position: 'absolute',
          bottom: '2px',
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: '6px',
          fontWeight: 900,
          letterSpacing: '0.5px',
          textTransform: 'uppercase',
          color: c.rank === '10' ? '#d32f2f' : c.rank === '2' ? '#1565c0' : c.rank === '8' ? '#7b1fa2' : '#e65100',
          opacity: 0.7,
        }}>
          {special}
        </div>
      )}
    </div>
  )
}
