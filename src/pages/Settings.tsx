import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { rememberSettings } from '../account';
import { DIFFICULTY_NAMES, type Difficulty } from '../difficulty';
import { ROUTES } from '../routes';
import {
  difficultyOptions,
  loadSettings,
  playableSettings,
  roundOptions,
  type GameSettings,
} from '../settings';
import { startGame } from '../useGame';
import './Settings.css';

/** How many spots each difficulty has, counted when the app was built. */
const POOL_SIZES = __DIFFICULTY_SPOTS__;
const DIFFICULTY_OPTIONS = difficultyOptions(POOL_SIZES);

const DIFFICULTY_HINTS: Record<Difficulty, string> = {
  easy: 'The easiest third',
  mixed: 'Every spot',
  hard: 'The hardest third',
};

/** "locations", or "easy locations", for the notes under the round choices. */
const spotsOf = (difficulty: Difficulty) =>
  difficulty === 'mixed' ? 'locations' : `${DIFFICULTY_NAMES[difficulty].toLowerCase()} locations`;

/** Chosen before each game from Home. Play again on the summary reuses the remembered choice. */
export default function Settings() {
  const navigate = useNavigate();
  // A remembered choice that's no longer on offer moves to one that plays the same.
  const [settings, setSettings] = useState(() => playableSettings(loadSettings(), POOL_SIZES));
  const roundChoices = roundOptions(POOL_SIZES[settings.difficulty]);

  const choose = (next: GameSettings) => {
    const playable = playableSettings(next, POOL_SIZES);
    setSettings(playable);
    rememberSettings(playable);
  };

  return (
    <main className="page settings">
      <h1>Game setup</h1>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          rememberSettings(settings);
          void startGame(settings);
          navigate(ROUTES.game);
        }}
      >
        <fieldset className="settings-group">
          <legend>Difficulty</legend>
          <div className="settings-choices">
            {DIFFICULTY_OPTIONS.map(({ difficulty, available }) => (
              <label key={difficulty} className="settings-choice">
                <input
                  type="radio"
                  name="difficulty"
                  value={difficulty}
                  checked={settings.difficulty === difficulty}
                  disabled={!available}
                  onChange={() => choose({ ...settings, difficulty })}
                />
                <span className="settings-choice-name">{DIFFICULTY_NAMES[difficulty]}</span>
                <span className="settings-choice-note">
                  {available ? DIFFICULTY_HINTS[difficulty] : 'Needs more playtests'}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="settings-group">
          <legend>Rounds per game</legend>
          <div className="settings-choices">
            {roundChoices.map(({ rounds, plays, available }) => (
              <label key={rounds} className="settings-choice">
                <input
                  type="radio"
                  name="rounds"
                  value={rounds}
                  checked={settings.rounds === rounds}
                  disabled={!available}
                  onChange={() => choose({ ...settings, rounds })}
                />
                <span className="settings-choice-rounds">{rounds}</span>
                <span className="settings-choice-label">rounds</span>
                {!available ? (
                  <span className="settings-choice-note">
                    Needs more {spotsOf(settings.difficulty)}
                  </span>
                ) : (
                  plays < rounds && (
                    <span className="settings-choice-note">
                      Plays all {plays} {spotsOf(settings.difficulty)}
                    </span>
                  )
                )}
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="button settings-start">
          Start game
        </button>
      </form>

      <nav className="page-nav settings-nav">
        <Link to={ROUTES.home}>Back to home</Link>
      </nav>
    </main>
  );
}
