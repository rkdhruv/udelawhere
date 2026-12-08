import { useEffect, useReducer, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { signIn, useAccount } from '../account';
import { formatPoints } from '../format';
import {
  boardRounds,
  boardStep,
  fetchLeaderboard,
  hasLeaderboard,
  LEADERBOARD_REFRESH_MS,
  LEADERBOARD_ROUNDS,
  LEADERBOARD_SIZE,
  LOADING,
  medal,
  type LeaderboardEntry,
} from '../leaderboard';
import { ROUTES } from '../routes';
import { MAX_POINTS } from '../scoring';
import { loadSettings } from '../settings';
import './Leaderboard.css';

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * The leaderboard (#60): every signed-in player's best Mixed game for 3, 5, or 10 rounds, ranked
 * by leaderboard() in Supabase. Anyone can open it, signed in or not.
 */
export default function Leaderboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [remembered] = useState(() => loadSettings().rounds);
  const rounds = boardRounds(searchParams.toString(), remembered);
  const account = useAccount();
  // The board is fetched again once sign-in settles, so the player's own entry is marked.
  const viewer = account.status === 'signed-in' ? account.userId : account.status;

  return (
    <main className="page leaderboard">
      <h1>Leaderboard</h1>
      <p className="leaderboard-intro">
        Each player’s best game on Mixed difficulty. Only games played while signed in count.
      </p>

      {!hasLeaderboard ? (
        <p className="leaderboard-message" role="status">
          This copy of UDelaWhere isn’t connected to the online leaderboard.
        </p>
      ) : (
        <>
          <fieldset className="leaderboard-picker">
            <legend>Rounds per game</legend>
            <div className="leaderboard-choices">
              {LEADERBOARD_ROUNDS.map((choice) => (
                <label key={choice} className="leaderboard-choice">
                  <input
                    type="radio"
                    name="rounds"
                    value={choice}
                    checked={rounds === choice}
                    onChange={() => setSearchParams({ rounds: String(choice) }, { replace: true })}
                  />
                  {choice} rounds
                </label>
              ))}
            </div>
          </fieldset>

          {/* Keyed so a new round count, or a sign-in, starts from "Loading" with nothing stale. */}
          <Board key={`${rounds}-${viewer}`} rounds={rounds} />

          {account.status === 'guest' && (
            <p className="leaderboard-join">
              Want your name up here?{' '}
              <button type="button" className="leaderboard-sign-in" onClick={() => signIn()}>
                Sign in with Google
              </button>{' '}
              before your next game.
            </p>
          )}
        </>
      )}

      <nav className="page-nav leaderboard-nav">
        <Link to={ROUTES.settings} className="button">
          Play
        </Link>
        <Link to={ROUTES.home}>Back to home</Link>
      </nav>
    </main>
  );
}

/** One round count's board, fetched now and again every LEADERBOARD_REFRESH_MS while visible. */
function Board({ rounds }: { rounds: number }) {
  const [board, dispatch] = useReducer(boardStep, LOADING);
  // Bumped by "Try again", to fetch straight away.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const load = () =>
      fetchLeaderboard(rounds, LEADERBOARD_SIZE).then(
        (entries) => live && dispatch({ type: 'loaded', entries }),
        () => live && dispatch({ type: 'failed' }),
      );
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, LEADERBOARD_REFRESH_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [rounds, attempt]);

  const retry = () => {
    dispatch({ type: 'retry' });
    setAttempt((n) => n + 1);
  };

  if (board.status === 'loading') {
    return (
      <p className="leaderboard-message" role="status">
        Loading the leaderboard…
      </p>
    );
  }
  if (board.status === 'failed' && !board.entries) {
    return (
      <div className="leaderboard-message" role="status">
        <p>Couldn’t load the leaderboard. Check your connection and try again.</p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const entries = board.entries!;
  if (entries.length === 0) {
    return (
      <p className="leaderboard-message" role="status">
        No {rounds}-round games yet. Play one and take first place.
      </p>
    );
  }
  return (
    <>
      <Table rounds={rounds} entries={entries} />
      <p className="leaderboard-stale" role="status">
        {board.status === 'failed' && 'Couldn’t refresh, so these scores may be out of date.'}
      </p>
    </>
  );
}

function Table({ rounds, entries }: { rounds: number; entries: readonly LeaderboardEntry[] }) {
  return (
    <table className="leaderboard-table">
      <caption className="visually-hidden">
        Top players for {rounds} rounds, out of {formatPoints(rounds * MAX_POINTS)} points
      </caption>
      <thead>
        <tr>
          <th scope="col">Rank</th>
          <th scope="col">Player</th>
          <th scope="col" className="leaderboard-number">
            Score
          </th>
          <th scope="col" className="leaderboard-date">
            Date
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const place = medal(entry.rank);
          return (
            <tr
              key={`${entry.rank}-${entry.displayName}-${entry.finishedAt}`}
              className={entry.isYou ? 'leaderboard-you' : undefined}
              aria-current={entry.isYou ? 'true' : undefined}
            >
              <td className="leaderboard-rank">
                <span className={place ? `leaderboard-medal leaderboard-${place}` : undefined}>
                  {entry.rank}
                </span>
              </td>
              <th scope="row" className="leaderboard-name">
                {entry.displayName}
                {entry.isYou && <span className="leaderboard-you-tag"> You</span>}
              </th>
              <td className="leaderboard-number">{formatPoints(entry.total)}</td>
              <td className="leaderboard-date">
                <time dateTime={entry.finishedAt}>{formatDay(entry.finishedAt)}</time>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
