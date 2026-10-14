import { useState } from 'react';
import { Marker, useMapEvents } from 'react-leaflet';
import type { LatLng } from '../scoring';
import CampusMap from './CampusMap';
import { guessPin } from './pins';
import './GuessMap.css';

function PinOnClick({ onPlace }: { onPlace: (point: LatLng) => void }) {
  useMapEvents({
    click: (event) => onPlace({ lat: event.latlng.lat, lng: event.latlng.lng }),
  });
  return null;
}

interface GuessMapProps {
  /** Called with the pinned point when the player presses Guess. */
  onGuess: (guess: LatLng) => void;
}

/** Campus map where the player taps to place (or move) a pin, then submits it with Guess. */
export default function GuessMap({ onGuess }: GuessMapProps) {
  const [pin, setPin] = useState<LatLng | null>(null);

  return (
    <div className="guess-map">
      <CampusMap className="guess-map-canvas">
        <PinOnClick onPlace={setPin} />
        {/* Not interactive, so a tap on the pin itself still moves it to the exact spot tapped. */}
        {pin && <Marker position={pin} icon={guessPin} interactive={false} />}
      </CampusMap>
      <button
        type="button"
        className="button"
        disabled={!pin}
        onClick={() => {
          if (pin) onGuess(pin);
        }}
      >
        {pin ? 'Guess' : 'Place your pin on the map'}
      </button>
    </div>
  );
}
