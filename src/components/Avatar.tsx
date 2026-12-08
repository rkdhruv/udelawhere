import { useState } from 'react';
import { avatarInitial } from '../profile';
import './Avatar.css';

/**
 * The signed-in player's Google photo, round. Without one, or if it doesn't load, the first letter
 * of their name instead. Decorative: their name is always next to it.
 */
export default function Avatar({
  url,
  name,
  className,
}: {
  url?: string;
  /** Missing while the profile loads; then the circle is empty. */
  name?: string;
  className?: string;
}) {
  // Which photo failed, so a new one (another player signing in) gets its own try.
  const [failed, setFailed] = useState<string>();
  const classes = className ? `avatar ${className}` : 'avatar';

  if (url && failed !== url) {
    return (
      <img
        className={classes}
        src={url}
        alt=""
        // Google's photo server can refuse requests that say which site they came from.
        referrerPolicy="no-referrer"
        onError={() => setFailed(url)}
      />
    );
  }
  return (
    <span className={`${classes} avatar-initial`} aria-hidden="true">
      {avatarInitial(name ?? '')}
    </span>
  );
}
