'use client'

import { forwardRef } from 'react'
import { motion, HTMLMotionProps } from 'motion/react'
import { CardData, SUIT_SYMBOL, SPECIALS, isRed } from '@/lib/cards'

type Props = Omit<HTMLMotionProps<'div'>, 'children'> & {
  card?: CardData | { id: string } | null
  faceDown?: boolean
  /** Card width in CSS (e.g. 'var(--cw-hand)' or '40px'). */
  w?: string
  selected?: boolean
  playable?: boolean
  dim?: boolean
  glow?: boolean
}

const FACE: Record<string, string> = { J: 'B', Q: 'D', K: 'K', A: 'A' }

const SuitGlyph = ({ suit }: { suit: string }) => <span className="glyph">{SUIT_SYMBOL[suit]}</span>

const Card = forwardRef<HTMLDivElement, Props>(function Card(
  { card, faceDown, w, selected, playable, dim, glow, className = '', style, ...rest },
  ref,
) {
  const sizeStyle = { ...(w ? { ['--w' as any]: w } : null), ...style }

  if (faceDown || !card || !('suit' in card)) {
    return (
      <motion.div
        ref={ref}
        className={`pc pc-back ${playable ? 'is-playable' : ''} ${glow ? 'is-glow' : ''} ${className}`}
        style={sizeStyle}
        {...rest}
      >
        <div className="pc-back-inner"><span className="pc-back-mark">S</span></div>
      </motion.div>
    )
  }

  const c = card as CardData
  const special = SPECIALS[c.rank]
  const face = FACE[c.rank]
  const label = face || c.rank

  return (
    <motion.div
      ref={ref}
      className={[
        'pc pc-front',
        isRed(c.suit) ? 'is-red' : 'is-black',
        selected ? 'is-selected' : '',
        playable ? 'is-playable' : '',
        dim ? 'is-dim' : '',
        special ? `sp-${special.key}` : '',
        className,
      ].join(' ')}
      style={sizeStyle}
      aria-label={`${c.rank} ${c.suit}`}
      {...rest}
    >
      <div className="pc-idx pc-idx-tl">
        <span className="pc-rank">{label}</span>
        <SuitGlyph suit={c.suit} />
      </div>
      <div className="pc-idx pc-idx-br">
        <span className="pc-rank">{label}</span>
        <SuitGlyph suit={c.suit} />
      </div>
      <div className={`pc-center ${face ? 'is-face' : ''}`}>
        {face && c.rank !== 'A' ? (
          <div className="pc-face">
            <span className="pc-face-letter">{label}</span>
            <span className="pc-face-suit">{SUIT_SYMBOL[c.suit]}</span>
          </div>
        ) : (
          <span className={`pc-pip ${c.rank === 'A' ? 'is-ace' : ''}`}>{SUIT_SYMBOL[c.suit]}</span>
        )}
      </div>
      {special && (
        <div className="pc-band"><span>{special.short}</span></div>
      )}
    </motion.div>
  )
})

export default Card
