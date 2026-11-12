import { Link } from 'react-router';
import { formatPoints } from '../format';
import { ROUTES } from '../routes';
import { DECAY_M, MAX_POINTS, PERFECT_RADIUS_M, scoreForDistance } from '../scoring';
import './Info.css';

/** Distances shown in the scoring table. Points come from the real scoring, so they stay true. */
const TABLE_METERS = [PERFECT_RADIUS_M, 25, 50, 100, 200, 500, 1000];

const formatMeters = (meters: number) => (meters >= 1000 ? `${meters / 1000} km` : `${meters} m`);

/** The full rules: a round, the map, and how a guess is scored. Linked from Home and the 404 page. */
export default function HowToPlay() {
  return (
    <main className="page info">
      <h1>How to play</h1>
      <p className="info-lead">
        Each round drops you into a 360° photo taken somewhere on the University of Delaware campus.
        Work out where you are, pin it on the map, and score points for getting close.
      </p>

      <section aria-labelledby="how-game">
        <h2 id="how-game">A game</h2>
        <p>
          Press Play on Home, then choose 3, 5, or 10 rounds. Each round is a different spot, and no
          spot comes up twice in one game.
        </p>
      </section>

      <section aria-labelledby="how-look">
        <h2 id="how-look">Look around</h2>
        <ul>
          <li>Drag the photo to turn in any direction.</li>
          <li>Scroll, or pinch on a phone, to zoom in on signs and buildings.</li>
          <li>
            The compass at the top shows which way you are facing. Tap it to turn and face north.
          </li>
        </ul>
      </section>

      <section aria-labelledby="how-guess">
        <h2 id="how-guess">Make your guess</h2>
        <ul>
          <li>
            Open the campus map: hover over it with a mouse, or tap <b>Open map</b>.
          </li>
          <li>Tap where you think the photo was taken. Tap somewhere else to move your pin.</li>
          <li>
            Press <b>Guess</b> to lock it in. You only get one guess per round.
          </li>
        </ul>
      </section>

      <section aria-labelledby="how-score">
        <h2 id="how-score">Scoring</h2>
        <p>
          A pin within {PERFECT_RADIUS_M} m of where the photo was taken earns the full{' '}
          {formatPoints(MAX_POINTS)} points. We allow those {PERFECT_RADIUS_M} m because GPS in
          phones and 360° cameras is often off by a few meters. Past that, points fall to about a
          third for every {DECAY_M} m further away.
        </p>
        <table className="info-table">
          <thead>
            <tr>
              <th scope="col">Distance</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {TABLE_METERS.map((meters) => (
              <tr key={meters}>
                <td>
                  {meters === PERFECT_RADIUS_M ? 'Within ' : ''}
                  {formatMeters(meters)}
                </td>
                <td>{formatPoints(scoreForDistance(meters))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="how-after">
        <h2 id="how-after">After each round</h2>
        <p>
          You see the spot&rsquo;s name, how far off you were, and your points. After the last
          round, the summary shows your total and every round on one map. Share sends your score
          without giving away any spots. Your best score for each game length and your recent games
          are kept in this browser and shown on Home.
        </p>
      </section>

      <nav className="page-nav info-nav" aria-label="More">
        <Link to={ROUTES.settings} className="button">
          Play
        </Link>
        <Link to={ROUTES.about}>About</Link>
        <Link to={ROUTES.home}>Back to home</Link>
      </nav>
    </main>
  );
}
