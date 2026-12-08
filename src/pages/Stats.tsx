import { Link } from 'react-router';
import { useAccount } from '../account';
import TrendChart from '../components/TrendChart';
import { formatDay, formatPoints, modeLabel } from '../format';
import { MAX_GAMES } from '../history';
import { usePlayerHistory } from '../playerHistory';
import { ROUTES } from '../routes';
import {
  percent,
  playerStats,
  recentTrend,
  trendChange,
  type TrendChange,
  type TrendPoint,
} from '../stats';
import './Stats.css';

const gamesLabel = (games: number) => `${formatPoints(games)} game${games === 1 ? '' : 's'}`;

/** One sentence on which way the player's recent games are heading. */
function trendSentence(change: TrendChange | undefined): string {
  if (!change) return 'Play a few more games to see which way your scores are heading.';
  const diff = change.recent - change.earlier;
  const lead = `Your last ${change.games} games averaged ${formatPoints(change.recent)} points per round`;
  if (diff === 0) return `${lead}, the same as the ${change.games} before.`;
  const direction = diff > 0 ? 'up' : 'down';
  return `${lead}, ${direction} ${formatPoints(Math.abs(diff))} from the ${change.games} before.`;
}

/** The trend's values as a table: the chart's text alternative, and its keyboard-free reading. */
function TrendTable({ points }: { points: readonly TrendPoint[] }) {
  return (
    <details className="stats-table">
      <summary>Show as a table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Played</th>
            <th scope="col">Game</th>
            <th scope="col">Total</th>
            <th scope="col">Per round</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point, i) => (
            <tr key={`${point.playedAt}-${i}`}>
              <td>
                <time dateTime={point.playedAt}>{formatDay(point.playedAt)}</time>
              </td>
              <td>{modeLabel(point)}</td>
              <td>{formatPoints(point.total)}</td>
              <td>{formatPoints(point.perRound)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/**
 * Games played, averages, bests, perfect rounds, and the trend of recent games, from the same
 * history as Home: the account's when signed in, else this browser's. Linked from Home and the
 * profile.
 */
export default function Stats() {
  const history = usePlayerHistory();
  const signedIn = useAccount().status === 'signed-in';
  const stats = playerStats(history);
  const trend = recentTrend(history);

  return (
    <main className="page stats">
      <h1>Your stats</h1>

      {stats.games === 0 ? (
        <section className="stats-empty">
          <p>
            No games yet. Finish a game and your scores, averages, and progress will show up here.
          </p>
          <Link to={ROUTES.settings} className="button">
            Play
          </Link>
        </section>
      ) : (
        <>
          <p className="stats-lead">
            {signedIn
              ? 'Your games from every device you’ve signed in on.'
              : 'Every game you’ve finished in this browser.'}
            {stats.capped &&
              ` Based on the ${MAX_GAMES} games kept: your latest, plus every best and perfect game.`}
          </p>

          <dl className="stats-overview">
            <div>
              <dt>Games played</dt>
              <dd>{formatPoints(stats.games)}</dd>
            </div>
            <div>
              <dt>Average per round</dt>
              <dd>{formatPoints(Math.round(stats.points / stats.roundsPlayed))}</dd>
            </div>
            <div>
              <dt>Perfect rounds</dt>
              <dd>{percent(stats.perfectRounds, stats.roundsPlayed)}%</dd>
              <dd className="stats-detail">
                {formatPoints(stats.perfectRounds)} of {formatPoints(stats.roundsPlayed)}
              </dd>
            </div>
          </dl>

          <section aria-labelledby="stats-modes">
            <h2 id="stats-modes">By game type</h2>
            <ul className="stats-modes">
              {stats.modes.map((mode) => (
                <li key={`${mode.rounds}-${mode.difficulty}`}>
                  <h3>{modeLabel(mode)}</h3>
                  <dl>
                    <div>
                      <dt>Played</dt>
                      <dd>{gamesLabel(mode.games)}</dd>
                    </div>
                    <div>
                      <dt>Average</dt>
                      <dd>{formatPoints(mode.averageTotal)}</dd>
                    </div>
                    <div>
                      <dt>Best</dt>
                      <dd className="stats-best">{formatPoints(mode.bestTotal)}</dd>
                    </div>
                    <div>
                      <dt>Perfect rounds</dt>
                      <dd>{percent(mode.perfectRounds, mode.roundsPlayed)}%</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="stats-trend">
            <h2 id="stats-trend">
              {trend.length === 1 ? 'Your latest game' : `Your last ${trend.length} games`}
            </h2>
            <figure className="stats-figure">
              <figcaption>{trendSentence(trendChange(trend))}</figcaption>
              <p className="stats-chart-title" aria-hidden="true">
                Points per round
              </p>
              <TrendChart
                points={trend}
                label={`Points per round, last ${gamesLabel(trend.length)}`}
              />
            </figure>
            <TrendTable points={trend} />
          </section>
        </>
      )}

      <nav className="page-nav stats-nav">
        <Link to={ROUTES.home}>Back to home</Link>
      </nav>
    </main>
  );
}
