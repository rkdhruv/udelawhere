import { Link } from 'react-router';
import ResultMap from '../components/ResultMap';
import { formatDistance, formatPoints } from '../format';
import { ROUTES } from '../routes';
import { MAX_POINTS, scoreGuess } from '../scoring';
import './RoundResult.css';

// Placeholder until game state (#11) passes in the real round. The location is the example entry
// from data/locations.example.json, and the guess is about 170 m from it.
const PLACEHOLDER_ROUND = {
  number: 1,
  total: 5,
  guess: { lat: 39.6807, lng: -75.7538 },
  location: { name: 'Memorial Hall steps', lat: 39.6795, lng: -75.7525 },
};

export default function RoundResult() {
  const { number, total, guess, location } = PLACEHOLDER_ROUND;
  const { distanceMeters, points } = scoreGuess(guess, location);
  const isLastRound = number === total;

  return (
    <main className="page round-result">
      <p className="round-result-round">
        Round {number} of {total}
      </p>
      <h1 className="round-result-name">{location.name}</h1>

      <ResultMap guess={guess} answer={location} />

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
