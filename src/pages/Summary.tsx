import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { stepProgress, useAnimationClock } from '../animation';
import { formatDistance, formatPoints } from '../format';
import { totalPoints, type RoundRecord } from '../game';
import { ROUTES } from '../routes';
import { SAMPLE_ROUNDS } from '../sampleRounds';
import { MAX_POINTS } from '../scoring';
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

interface SummaryProps {
  /** Finished rounds in play order. Defaults to sample rounds until game state (#11) passes real ones. */
  rounds?: readonly RoundRecord[];
}

export default function Summary({ rounds = SAMPLE_ROUNDS }: SummaryProps) {
  const lastRowStartMs = rowStartMs(rounds.length - 1);
  const endMs = rounds.length > 0 ? lastRowStartMs + COUNT_MS : 0;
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
        <h1 className="summary-title summary-reveal">Final score</h1>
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
        {rounds.length > 0 ? (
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
                <tr
                  key={round.locationId}
                  className="summary-reveal"
                  style={revealAt(rowStartMs(i))}
                >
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
        ) : (
          <p className="summary-empty summary-reveal" style={revealAt(450)}>
            No rounds were played.
          </p>
        )}

        <nav
          className="summary-actions summary-reveal"
          style={revealAt(endMs + 150)}
          aria-label="What next"
        >
          <Link to={ROUTES.game} className="summary-button summary-button-primary">
            Play again
          </Link>
          <Link to={ROUTES.home} className="summary-button">
            Home
          </Link>
        </nav>
      </section>
    </main>
  );
}
