import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { rememberSettings } from '../account';
import { LOCATIONS } from '../locations';
import { ROUTES } from '../routes';
import { loadSettings, roundOptions, type GameSettings } from '../settings';
import { startGame } from '../useGame';
import './Settings.css';

const ROUND_OPTIONS = roundOptions(LOCATIONS.length);

/** The largest choice still on offer, which plays every location there is. */
const MOST_ROUNDS = ROUND_OPTIONS.filter((option) => option.available).at(-1)!.rounds;

/** Remembered settings, with a choice that is no longer on offer moved to one that plays the same. */
function initialSettings(): GameSettings {
  const settings = loadSettings();
  const option = ROUND_OPTIONS.find((option) => option.rounds === settings.rounds);
  return option?.available ? settings : { ...settings, rounds: MOST_ROUNDS };
}

/** Chosen before each game from Home. Play again on the summary reuses the remembered choice. */
export default function Settings() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(initialSettings);

  const choose = (next: GameSettings) => {
    setSettings(next);
    rememberSettings(next);
  };

  return (
    <main className="page settings">
      <h1>Game setup</h1>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          rememberSettings(settings);
          startGame(settings);
          navigate(ROUTES.game);
        }}
      >
        <fieldset className="settings-group">
          <legend>Rounds per game</legend>
          <div className="settings-choices">
            {ROUND_OPTIONS.map(({ rounds, plays, available }) => (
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
                  <span className="settings-choice-note">Needs more locations</span>
                ) : (
                  plays < rounds && (
                    <span className="settings-choice-note">Plays all {plays} locations</span>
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
