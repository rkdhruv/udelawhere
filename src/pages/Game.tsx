import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import GuessMap from '../components/GuessMap';
import PanoramaViewer from '../components/PanoramaViewer';
import { formatPoints } from '../format';
import { ROUTES } from '../routes';
import './Game.css';

// Placeholder round until game state (#11) picks the location and keeps score.
const PLACEHOLDER_ROUND = {
  number: 1,
  total: 5,
  score: 0,
  photo: `${import.meta.env.BASE_URL}photos/north-green-mid.jpg`,
};

/** How long the map stays open after the mouse leaves it, so brushing past its edge doesn't close it. */
const CLOSE_DELAY_MS = 300;

export default function Game() {
  const navigate = useNavigate();
  const { number, total, score, photo } = PLACEHOLDER_ROUND;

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

  return (
    <main className="game">
      <PanoramaViewer src={photo} className="game-panorama" />

      <dl className="game-hud">
        <div>
          <dt>Round</dt>
          <dd>
            {number} / {total}
          </dd>
        </div>
        <div>
          <dt>Score</dt>
          <dd>{formatPoints(score)}</dd>
        </div>
      </dl>

      <section
        className={mapOpen ? 'game-map game-map-open' : 'game-map'}
        aria-label="Guess map"
        onPointerEnter={(event) => event.pointerType === 'mouse' && openMap()}
        onPointerLeave={(event) => event.pointerType === 'mouse' && closeMapSoon()}
      >
        <div id="game-map-sheet" className="game-map-sheet">
          {/* The guess is dropped for now; game state (#11) will carry it to the result screen. */}
          <GuessMap onGuess={() => navigate(ROUTES.roundResult)} />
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
