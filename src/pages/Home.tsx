import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { formatPoints } from '../format';
import { totalPoints } from '../game';
import { isFinished } from '../gameState';
import { ROUTES } from '../routes';
import { MAX_POINTS, PERFECT_RADIUS_M, scoreForDistance } from '../scoring';
import { startDaily, todaysDaily } from '../useGame';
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

/** Today's daily challenge: starts it, picks it up, or shows its result once played. */
function DailyChallenge() {
  const navigate = useNavigate();
  // How far the player has got with today's challenge, as of arriving on Home.
  const [daily] = useState(todaysDaily);
  const played = daily.rounds.length;
  const rounds = daily.locations.length;

  let label = 'Daily challenge';
  let note = `Today's ${rounds} spots, the same for everyone. New ones at midnight.`;
  if (isFinished(daily)) {
    const total = formatPoints(totalPoints(daily.rounds));
    const possible = formatPoints(rounds * MAX_POINTS);
    label = "See today's result";
    note = `You scored ${total} of ${possible} today. A new challenge starts at midnight.`;
  } else if (played > 0) {
    label = 'Continue daily challenge';
    note = `You're on round ${played + 1} of ${rounds}.`;
  }

  return (
    <div className="home-daily">
      <button
        type="button"
        className="home-daily-button"
        onClick={() => navigate(isFinished(startDaily()) ? ROUTES.summary : ROUTES.game)}
      >
        {label}
      </button>
      <p className="home-daily-note">{note}</p>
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

        <DailyChallenge />
      </section>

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
