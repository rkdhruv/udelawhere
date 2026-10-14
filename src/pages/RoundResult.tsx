import { Link, Navigate } from 'react-router';
import ResultMap from '../components/ResultMap';
import { formatDistance, formatPoints } from '../format';
import { ROUTES } from '../routes';
import { MAX_POINTS } from '../scoring';
import { useGame } from '../useGame';
import './RoundResult.css';

export default function RoundResult() {
  const game = useGame();
  const round = game?.rounds.at(-1);
  // No round played yet in this tab, such as a link opened on its own: start from Home.
  if (!game || !round) return <Navigate to={ROUTES.home} replace />;

  const { locationName, guess, actual, distanceMeters, points } = round;
  const number = game.rounds.length;
  const total = game.locations.length;
  const isLastRound = number === total;

  return (
    <main className="page round-result">
      <p className="round-result-round">
        Round {number} of {total}
      </p>
      <h1 className="round-result-name">{locationName}</h1>

      <ResultMap guess={guess} answer={actual} />

      <dl className="round-result-stats">
        <div>
          <dt>Distance</dt>
          <dd>{formatDistance(distanceMeters)}</dd>
        </div>
        <div>
          <dt>Points</dt>
          <dd>
            {formatPoints(points)} <span>/ {formatPoints(MAX_POINTS)}</span>
          </dd>
        </div>
      </dl>

      <Link className="button round-result-next" to={isLastRound ? ROUTES.summary : ROUTES.game}>
        {isLastRound ? 'See results' : 'Next round'}
      </Link>
    </main>
  );
}
