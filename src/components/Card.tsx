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
  small?: boolean
  onClick?: () => void
  style?: React.CSSProperties
  className?: string
}

const suitSymbols: Record<string, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
}

const suitColors: Record<string, string> = {
  hearts: 'suit-red',
  diamonds: 'suit-red',
  clubs: 'suit-black',
  spades: 'suit-black',
}

export default function Card({
  card,
  faceDown = false,
  selected = false,
  playable = false,
  small = false,
  onClick,
  style,
  className = '',
}: CardProps) {
  if (faceDown || !card || !('suit' in card)) {
    return (
      <div
        className={`card card-back ${small ? 'scale-75' : ''} ${className}`}
        onClick={onClick}
        style={style}
      />
    )
  }

  const c = card as CardData
  const color = suitColors[c.suit]
  const symbol = suitSymbols[c.suit]

  return (
    <div
      className={`card card-front ${color} ${selected ? 'selected' : ''} ${playable ? 'playable' : ''} ${small ? 'scale-75' : ''} ${className}`}
      onClick={onClick}
      style={style}
    >
      <div className={`card-mini ${color}`}>
        <span>{c.rank}</span>
        <span style={{ fontSize: '8px' }}>{symbol}</span>
      </div>
      <div className={`card-mini-bottom ${color}`}>
        <span>{c.rank}</span>
        <span style={{ fontSize: '8px' }}>{symbol}</span>
      </div>
      <div className="card-suit" style={{ fontSize: small ? '18px' : '26px' }}>{symbol}</div>
      <div className="card-rank" style={{ fontSize: small ? '12px' : '16px', marginTop: '-2px' }}>{c.rank}</div>
    </div>
  )
}
