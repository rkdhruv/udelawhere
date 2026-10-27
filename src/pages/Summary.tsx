import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate } from 'react-router';
import { stepProgress, useAnimationClock } from '../animation';
import SummaryMap from '../components/SummaryMap';
import { formatDay, formatDistance, formatPoints } from '../format';
import { totalPoints, type RoundRecord } from '../game';
import { isFinished } from '../gameState';
import { ROUTES } from '../routes';
import { MAX_POINTS } from '../scoring';
import { shareResult, shareText, siteUrl, type ShareOutcome } from '../share';
import { useGame } from '../useGame';
import './Summary.css';

/**
 * Entrance timeline, in ms from mount. Rows land one after another, each counting up its distance
 * and points, and the headline total climbs as each round's points come in.
 */
const FIRST_ROW_MS = 700;
const ROW_STAGGER_MS = 450;
const COUNT_MS = 900;
const rowStartMs = (i: number) => FIRST_ROW_MS + i * ROW_STAGGER_MS;

/** Sets the CSS entrance delay for a `.summary-reveal` element. */
const revealAt = (ms: number) => ({ '--delay': `${ms}ms` }) as CSSProperties;

/**
 * A number mid count-up. The final value sits underneath, invisible, so the box is its final size
 * from the start (no layout shift) and screen readers only hear the final value.
 */
function RollingNumber({ current, final }: { current: string; final: string }) {
  return (
    <span className="summary-rolling">
      <span className="summary-rolling-final">{final}</span>
      <span aria-hidden="true">{current}</span>
    </span>
  );
}

/** What the status line says after a share, and for how long. */
const SHARE_STATUS: Record<ShareOutcome, string> = {
  shared: '',
  cancelled: '',
  copied: 'Copied! Paste it into a group chat.',
  failed: "Couldn't share or copy. Try again.",
};
const SHARE_STATUS_MS = 4000;

/** Shares a spoiler-free summary of the game, or copies it where there is no share sheet. */
function ShareButton({ rounds, daily }: { rounds: readonly RoundRecord[]; daily?: string }) {
  const [outcome, setOutcome] = useState<ShareOutcome>();
  const clearTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(clearTimer.current), []);

  const share = async () => {
    const result = await shareResult(shareText(rounds, siteUrl(), daily));
    window.clearTimeout(clearTimer.current);
    setOutcome(result);
    clearTimer.current = window.setTimeout(() => setOutcome(undefined), SHARE_STATUS_MS);
  };

  return (
    <>
      <button type="button" className="summary-button" onClick={share}>
        {outcome === 'copied' ? 'Copied' : 'Share'}
      </button>
      {/* Always in the page, so screen readers announce it when the text changes. */}
      <p className="summary-share-status" role="status">
        {outcome && SHARE_STATUS[outcome]}
      </p>
    </>
  );
}

export default function Summary() {
  const game = useGame();
  // No game in this tab, such as a link opened on its own: start from Home.
  if (!game || game.locations.length === 0) return <Navigate to={ROUTES.home} replace />;
  // Opened before the last guess: go back and finish the game.
  if (!isFinished(game)) return <Navigate to={ROUTES.game} replace />;
  return <FinalScore rounds={game.rounds} daily={game.daily} />;
}

/**
 * The finished game's total, round-by-round table, and map. `rounds` is never empty. For a daily
 * challenge, `daily` is its day; starting the challenge again once it is played lands here too.
 */
function FinalScore({ rounds, daily }: { rounds: readonly RoundRecord[]; daily?: string }) {
  const lastRowStartMs = rowStartMs(rounds.length - 1);
  const endMs = lastRowStartMs + COUNT_MS;
  const elapsedMs = useAnimationClock(endMs);

  const shown = rounds.map((round, i) => {
    const progress = stepProgress(elapsedMs, rowStartMs(i), COUNT_MS);
    return {
      progress,
      distanceMeters: round.distanceMeters * progress,
      points: Math.round(round.points * progress),
    };
  });
  const shownTotal = shown.reduce((sum, row) => sum + row.points, 0);
  const total = totalPoints(rounds);
  const possible = rounds.length * MAX_POINTS;
  const done = elapsedMs >= endMs;

  return (
    <main className="summary">
      <header className="summary-hero">
        <h1 className="summary-title summary-reveal">
          {daily ? `Daily challenge, ${formatDay(daily)}` : 'Final score'}
        </h1>
        <p className="summary-total">
          <span
            className={`summary-total-points summary-reveal${done && total > 0 ? ' summary-total-done' : ''}`}
            style={revealAt(150)}
          >
            <RollingNumber current={formatPoints(shownTotal)} final={formatPoints(total)} />
          </span>
          <span className="summary-total-possible summary-reveal" style={revealAt(300)}>
            out of {formatPoints(possible)}
          </span>
        </p>
      </header>

      <section className="summary-body">
        <table className="summary-rounds">
          <caption className="summary-reveal" style={revealAt(450)}>
            Rounds
          </caption>
          <thead className="summary-reveal" style={revealAt(450)}>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Round</span>
              </th>
              <th scope="col">Location</th>
              <th scope="col">Distance</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {rounds.map((round, i) => (
              <tr key={round.locationId} className="summary-reveal" style={revealAt(rowStartMs(i))}>
                <td className="summary-round-number">{i + 1}</td>
                <th scope="row">{round.locationName}</th>
                <td className="summary-number">
                  <RollingNumber
                    current={formatDistance(shown[i].distanceMeters)}
                    final={formatDistance(round.distanceMeters)}
                  />
                </td>
                <td className="summary-number">
                  <RollingNumber
                    current={formatPoints(shown[i].points)}
                    final={formatPoints(round.points)}
                  />
                  <span className="summary-bar" aria-hidden="true">
                    <span
                      style={{
                        width: `${(round.points / MAX_POINTS) * shown[i].progress * 100}%`,
                      }}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="summary-reveal" style={revealAt(lastRowStartMs + ROW_STAGGER_MS)}>
            <tr>
              <td />
              <th scope="row" colSpan={2}>
                Total
              </th>
              <td className="summary-number">
                <RollingNumber current={formatPoints(shownTotal)} final={formatPoints(total)} />
              </td>
            </tr>
          </tfoot>
        </table>

        <section
          className="summary-map-section summary-reveal"
          style={revealAt(endMs)}
          aria-labelledby="summary-map-heading"
        >
          <h2 id="summary-map-heading">On the map</h2>
          <SummaryMap rounds={rounds} />
        </section>

        <nav
          className="summary-actions summary-reveal"
          style={revealAt(endMs + 300)}
          aria-label="What next"
        >
          {/* Starts a regular game with the remembered settings: a daily challenge plays once. */}
          <Link to={ROUTES.game} className="summary-button summary-button-primary">
            {daily ? 'Play a regular game' : 'Play again'}
          </Link>
          <ShareButton rounds={rounds} daily={daily} />
          <Link to={ROUTES.home} className="summary-button">
            Home
          </Link>
        </nav>
      </section>
    </main>
  );
}
