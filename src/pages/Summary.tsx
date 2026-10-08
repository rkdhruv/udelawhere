import { Link } from 'react-router';
import { formatDistance, formatPoints } from '../format';
import { totalPoints, type RoundRecord } from '../game';
import { ROUTES } from '../routes';
import { SAMPLE_ROUNDS } from '../sampleRounds';
import { MAX_POINTS } from '../scoring';
import './Summary.css';

interface SummaryProps {
  /** Finished rounds in play order. Defaults to sample rounds until game state (#11) passes real ones. */
  rounds?: readonly RoundRecord[];
}

export default function Summary({ rounds = SAMPLE_ROUNDS }: SummaryProps) {
  const total = totalPoints(rounds);
  const possible = rounds.length * MAX_POINTS;

  return (
    <main className="summary">
      <header className="summary-hero">
        <h1 className="summary-title">Final score</h1>
        <p className="summary-total">
          <span className="summary-total-points">{formatPoints(total)}</span>
          <span className="summary-total-possible">out of {formatPoints(possible)}</span>
        </p>
      </header>

      <section className="summary-body">
        {rounds.length > 0 ? (
          <table className="summary-rounds">
            <caption>Rounds</caption>
            <thead>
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
                <tr key={round.locationId}>
                  <td className="summary-round-number">{i + 1}</td>
                  <th scope="row">{round.locationName}</th>
                  <td className="summary-number">{formatDistance(round.distanceMeters)}</td>
                  <td className="summary-number">
                    {formatPoints(round.points)}
                    <span className="summary-bar" aria-hidden="true">
                      <span style={{ width: `${(round.points / MAX_POINTS) * 100}%` }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <th scope="row" colSpan={2}>
                  Total
                </th>
                <td className="summary-number">{formatPoints(total)}</td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="summary-empty">No rounds were played.</p>
        )}

        <nav className="summary-actions" aria-label="What next">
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
