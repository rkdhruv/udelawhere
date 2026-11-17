import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Viewer } from '@photo-sphere-viewer/core';
import Compass from '../components/Compass';
import GuessMap from '../components/GuessMap';
import PanoramaViewer from '../components/PanoramaViewer';
import { formatPoints } from '../format';
import { totalPoints } from '../game';
import { currentPhoto } from '../gameState';
import { photoTiles, photoUrl, previewUrl } from '../locations';
import { ROUTES } from '../routes';
import { loadSettings } from '../settings';
import { resumeOrStartGame, startGame, submitGuess, useGameState } from '../useGame';
import './Game.css';

/** How long the map stays open after the mouse leaves it, so brushing past its edge doesn't close it. */
const CLOSE_DELAY_MS = 300;

export default function Game() {
  const navigate = useNavigate();
  const { game, pending, problem } = useGameState();

  // Play on Home, Play again on the summary, and opening /game directly all land here. Only on
  // arrival, so the last guess of a game doesn't start the next one before the result shows.
  useEffect(() => resumeOrStartGame(), []);

  // The minimap opens while a mouse is over it, or on a tap or click of its toggle.
  const [mapOpen, setMapOpen] = useState(false);
  const closeTimer = useRef<number>(undefined);
  const openMap = () => {
    window.clearTimeout(closeTimer.current);
    setMapOpen(true);
  };
  const closeMapSoon = () => {
    closeTimer.current = window.setTimeout(() => setMapOpen(false), CLOSE_DELAY_MS);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // The panorama's viewer, which the compass follows and turns.
  const [viewer, setViewer] = useState<Viewer>();

  const photo = game && currentPhoto(game);
  if (!game || !photo) {
    // Waiting for the game server to hand out a new game, or it couldn't.
    return (
      <main className="game game-waiting">
        {problem && !pending && (
          <div className="game-problem" role="alert">
            <p>{problem}</p>
            <button type="button" className="button" onClick={() => startGame(loadSettings())}>
              Try again
            </button>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="game">
      <PanoramaViewer
        src={photoUrl(photo)}
        preview={previewUrl(photo)}
        tiles={photoTiles(photo)}
        className="game-panorama"
        onViewerChange={setViewer}
      />

      <div className="game-top">
        <dl className="game-hud">
          <div>
            <dt>Round</dt>
            <dd>
              {game.rounds.length + 1} / {game.photos.length}
            </dd>
          </div>
          <div>
            <dt>Score</dt>
            <dd>{formatPoints(totalPoints(game.rounds))}</dd>
          </div>
        </dl>
        {photo.heading !== null && (
          <Compass viewer={viewer} heading={photo.heading} className="game-compass" />
        )}
      </div>

      <section
        className={mapOpen ? 'game-map game-map-open' : 'game-map'}
        aria-label="Guess map"
        onPointerEnter={(event) => event.pointerType === 'mouse' && openMap()}
        onPointerLeave={(event) => event.pointerType === 'mouse' && closeMapSoon()}
      >
        <div id="game-map-sheet" className="game-map-sheet">
          <GuessMap
            onGuess={async (guess) => {
              // The answer comes from the game server; show it once it's in.
              if (await submitGuess(guess)) navigate(ROUTES.roundResult);
            }}
          />
          {pending === 'guess' && (
            <p className="game-map-status" role="status">
              Scoring your guess…
            </p>
          )}
          {problem && !pending && (
            <p className="game-map-status game-map-problem" role="alert">
              {problem}
            </p>
          )}
        </div>
        <button
          type="button"
          className="game-map-toggle"
          aria-controls="game-map-sheet"
          aria-expanded={mapOpen}
          aria-label={mapOpen ? 'Close map' : 'Open map'}
          onClick={() => (mapOpen ? setMapOpen(false) : openMap())}
        >
          <span aria-hidden="true">{mapOpen ? '×' : 'Open map'}</span>
        </button>
      </section>
    </main>
  );
}
