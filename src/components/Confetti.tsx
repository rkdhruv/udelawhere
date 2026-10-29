import type { CSSProperties } from 'react';
import './Confetti.css';

/** Gold, white, and fog, so the burst reads as the game's own colors on sign blue. */
const COLORS = ['var(--color-pin-gold)', 'var(--color-white)', 'var(--color-fog)'];

const PIECE_COUNT = 44;

/**
 * Where each piece flies, worked out once. Spreading by the golden ratio makes the burst look
 * random without ever clumping, and keeps it the same on every render.
 */
const PIECES = Array.from({ length: PIECE_COUNT }, (_, i) => {
  const spread = (i * 0.618034) % 1;
  // Up and out in a 140° fan, then falling under gravity.
  const angle = ((-90 + (spread - 0.5) * 140) * Math.PI) / 180;
  const speed = 120 + ((i * 37) % 11) * 14;
  const isStreamer = i % 3 === 0;
  return {
    '--dx': `${Math.round(Math.cos(angle) * speed * 1.8)}px`,
    '--up': `${Math.round(Math.sin(angle) * speed)}px`,
    '--fall': `${220 + ((i * 53) % 7) * 35}px`,
    '--spin': `${(i % 2 ? 1 : -1) * (360 + ((i * 97) % 360))}deg`,
    '--delay': `${(i % 5) * 35}ms`,
    '--duration': `${1500 + ((i * 29) % 9) * 70}ms`,
    '--color': COLORS[i % COLORS.length],
    '--width': isStreamer ? '5px' : '9px',
    '--height': isStreamer ? '14px' : '7px',
  } as CSSProperties;
});

/** A one-off burst of confetti from the middle of its parent, for a new personal best. */
export default function Confetti() {
  return (
    <span className="confetti" aria-hidden="true">
      {PIECES.map((style, i) => (
        <span key={i} style={style} />
      ))}
    </span>
  );
}
