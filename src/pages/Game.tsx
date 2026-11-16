import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Viewer } from '@photo-sphere-viewer/core';
import Compass from '../components/Compass';
import GuessMap from '../components/GuessMap';
import PanoramaViewer from '../components/PanoramaViewer';
import { formatPoints } from '../format';
import { totalPoints } from '../game';
import { currentLocation } from '../gameState';
import { photoTiles, photoUrl, previewUrl } from '../locations';
import { ROUTES } from '../routes';
import { resumeOrStartGame, submitGuess, useGame } from '../useGame';
import './Game.css';

/** How long the map stays open after the mouse leaves it, so brushing past its edge doesn't close it. */
const CLOSE_DELAY_MS = 300;

export default function Game() {
  const navigate = useNavigate();
  const game = useGame();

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

  const location = game && currentLocation(game);
  if (!game || !location) return <main className="game" />;

  return (
    <main className="game">
      <PanoramaViewer
        src={photoUrl(location)}
        preview={previewUrl(location)}
        tiles={photoTiles(location)}
        className="game-panorama"
        onViewerChange={setViewer}
      />

      <div className="game-top">
        <dl className="game-hud">
          <div>
            <dt>Round</dt>
            <dd>
              {game.rounds.length + 1} / {game.locations.length}
            </dd>
          </div>
          <div>
            <dt>Score</dt>
            <dd>{formatPoints(totalPoints(game.rounds))}</dd>
          </div>
        </dl>
        {location.heading !== null && (
          <Compass viewer={viewer} heading={location.heading} className="game-compass" />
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
            onGuess={(guess) => {
              submitGuess(guess);
              navigate(ROUTES.roundResult);
            }}
          />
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
