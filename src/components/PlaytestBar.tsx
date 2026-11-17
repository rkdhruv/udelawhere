import { useLocation } from 'react-router';
import { ROUTES } from '../routes';
import { downloadPlaytest, stopPlaytest, usePlaytest } from '../usePlaytest';
import './PlaytestBar.css';

/**
 * A strip above the page showing that a playtest is recording, with the guesses so far and a way to
 * download them. Hidden while playing, so it never covers the photo or the map, and when no
 * playtest is on.
 */
export default function PlaytestBar() {
  const { player, guesses } = usePlaytest();
  const { pathname } = useLocation();
  if (!player || pathname === ROUTES.game) return null;

  return (
    <aside className="playtest-bar" aria-label="Playtest">
      <span>
        Playtest: <b>{player}</b>, {guesses.length} {guesses.length === 1 ? 'guess' : 'guesses'}
      </span>
      <button type="button" onClick={downloadPlaytest} disabled={guesses.length === 0}>
        Download
      </button>
      <button type="button" onClick={stopPlaytest}>
        Stop
      </button>
    </aside>
  );
}
