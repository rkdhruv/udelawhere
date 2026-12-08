import { useState } from 'react';
import { Link } from 'react-router';
import AccountBar from '../components/AccountBar';
import { formatPoints } from '../format';
import { useAccount } from '../account';
import { DIFFICULTY_NAMES } from '../difficulty';
import { bestGames, perfectGames, recentGames, type Mode } from '../history';
import { hasLeaderboard } from '../leaderboard';
import { photoUrl, previewUrl } from '../locations';
import { clearHistory, usePlayerHistory } from '../playerHistory';
import { ROUTES } from '../routes';
import { MAX_POINTS, PERFECT_RADIUS_M, scoreForDistance } from '../scoring';
import { roundEmoji } from '../share';
import './Home.css';

/**
 * Distance rings drawn around the Play pin, innermost first. `radius` is in the target's
 * 200-unit viewBox; points come from the real scoring so the rings stay true if it is retuned.
 */
const RINGS = [
  { meters: PERFECT_RADIUS_M, radius: 26 },
  { meters: 50, radius: 50 },
  { meters: 200, radius: 74 },
  { meters: 500, radius: 98 },
].map((ring) => ({ ...ring, points: scoreForDistance(ring.meters) }));

const roundsLabel = (rounds: number) => `${rounds} round${rounds === 1 ? '' : 's'}`;

/** "5 rounds", or "5 rounds, Easy" for a game that wasn't Mixed, so today's games read as before. */
const modeLabel = ({ rounds, difficulty }: Mode) =>
  difficulty === 'mixed'
    ? roundsLabel(rounds)
    : `${roundsLabel(rounds)}, ${DIFFICULTY_NAMES[difficulty]}`;

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** How many perfect games (every round full points) the player has had in a mode. */
function PerfectCount({ count }: { count: number }) {
  return (
    <span
      className={count > 0 ? 'home-bests-perfect home-bests-perfect-some' : 'home-bests-perfect'}
    >
      <span aria-hidden="true">★ </span>
      {count} perfect {count === 1 ? 'game' : 'games'}
    </span>
  );
}

/**
 * Best score per mode and the latest games: from the account if signed in, else from this browser.
 * Hidden until a game is finished.
 */
function YourGames() {
  const history = usePlayerHistory();
  const signedIn = useAccount().status === 'signed-in';
  const [clearing, setClearing] = useState(false);
  if (history.length === 0) return null;

  const clear = async () => {
    const where = signedIn ? ' from your account, on every device' : '';
    const question = `Clear your best scores and recent games${where}? This can’t be undone.`;
    if (!window.confirm(question)) return;
    setClearing(true);
    const cleared = await clearHistory();
    setClearing(false);
    if (!cleared) window.alert('Couldn’t clear your games. Check your connection and try again.');
  };

  return (
    <section className="home-games" aria-labelledby="home-games-title">
      <h2 id="home-games-title">Your games</h2>

      <h3>Personal best</h3>
      <ul className="home-bests">
        {bestGames(history).map((game) => (
          <li key={`${game.rounds}-${game.difficulty}`}>
            <span className="home-bests-mode">{modeLabel(game)}</span>
            <span className="home-bests-total">{formatPoints(game.total)}</span>
            <span className="home-bests-possible">of {formatPoints(game.rounds * MAX_POINTS)}</span>
            <PerfectCount count={perfectGames(history, game)} />
          </li>
        ))}
      </ul>

      <h3>Recent games</h3>
      <ol className="home-recent">
        {recentGames(history).map((game, i) => (
          <li key={`${game.playedAt}-${i}`}>
            <time dateTime={game.playedAt}>{formatDay(game.playedAt)}</time>
            <span>{modeLabel(game)}</span>
            <span className="home-recent-total">{formatPoints(game.total)}</span>
            <span className="home-recent-squares" aria-hidden="true">
              {game.points.map(roundEmoji).join('')}
            </span>
          </li>
        ))}
      </ol>

      <button type="button" className="home-clear" onClick={clear} disabled={clearing}>
        Clear history
      </button>
    </section>
  );
}

/**
 * A random campus photo panning slowly sideways under a blue wash, behind the hero (but not the
 * target, which is plain blue). The photos are 360° panoramas, so two copies side by side loop
 * without a seam.
 */
function HeroBackdrop() {
  const [image] = useState(
    () => __PHOTO_IMAGES__[Math.floor(Math.random() * __PHOTO_IMAGES__.length)],
  );
  if (!image) return null;
  return (
    <div className="home-backdrop" aria-hidden="true">
      <div
        className="home-backdrop-pan"
        // The full photo paints over the small preview once it loads; zoomed in, the preview alone
        // is blurry.
        style={{
          backgroundImage: `url("${photoUrl({ image })}"), url("${previewUrl({ image })}")`,
        }}
      />
    </div>
  );
}

export default function Home() {
  const [bullseye, fifty, twoHundred] = RINGS;
  // Bumped on each hover of Play; re-keying the ripple remounts it, which restarts its animation.
  const [rippleReplays, setRippleReplays] = useState(0);

  return (
    <main className="home">
      <section className="home-hero" aria-labelledby="home-title">
        <HeroBackdrop />
        <AccountBar />
        <h1 id="home-title" className="home-title">
          UDelaWhere
        </h1>
        <p className="home-intro">
          A 360° photo was taken somewhere on the University of Delaware campus. Look around, then
          pin where you think it was.
        </p>

        <div className="home-target">
          <svg className="home-rings" viewBox="-100 -100 200 200" aria-hidden="true">
            {/* Largest first, so each smaller ring paints over the one outside it. */}
            {[...RINGS].reverse().map((ring) => (
              <circle key={ring.meters} r={ring.radius} />
            ))}
            <ellipse className="home-pin-shadow" rx="9" ry="3" />
            <circle
              key={rippleReplays}
              className={rippleReplays ? 'home-ripple home-ripple-replay' : 'home-ripple'}
              r={bullseye.radius}
            />
          </svg>

          {RINGS.map((ring) => (
            <span
              key={ring.meters}
              className="home-ring-label"
              style={{ top: `${50 + ring.radius / 2}%` }}
              aria-hidden="true"
            >
              <b>{ring.meters} m:</b> {formatPoints(ring.points)} pts
            </span>
          ))}

          <Link
            to={ROUTES.settings}
            className="home-play"
            onPointerEnter={() => setRippleReplays((n) => n + 1)}
          >
            <svg className="home-pin" viewBox="0 0 60 76" aria-hidden="true">
              <path d="M30 76C30 76 0 46 0 30a30 30 0 0 1 60 0c0 16-30 46-30 46Z" />
            </svg>
            <span className="home-play-text">Play</span>
          </Link>
        </div>

        {hasLeaderboard && (
          <Link to={ROUTES.leaderboard} className="home-leaderboard">
            <span aria-hidden="true">🏆 </span>Leaderboard
          </Link>
        )}
      </section>

      <YourGames />

      <section className="home-steps" aria-labelledby="home-how-to-play">
        <h2 id="home-how-to-play">How to play</h2>
        <ol>
          <li>
            <h3>Look around</h3>
            <p>Drag the 360° photo to turn in any direction and spot landmarks.</p>
          </li>
          <li>
            <h3>Drop a pin</h3>
            <p>Tap the campus map where you think the photo was taken, then make your guess.</p>
          </li>
          <li>
            <h3>Score points</h3>
            <p>
              A pin within {bullseye.meters} m earns the full {formatPoints(MAX_POINTS)} points.
              Points drop off with distance: {fifty.meters} m away earns{' '}
              {formatPoints(fifty.points)}, and {twoHundred.meters} m earns{' '}
              {formatPoints(twoHundred.points)}.
            </p>
          </li>
        </ol>
      </section>
    </main>
  );
}
