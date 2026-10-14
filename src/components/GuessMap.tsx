import { useState } from 'react';
import { divIcon, type LatLngBoundsExpression } from 'leaflet';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { LatLng } from '../scoring';
import './GuessMap.css';

/**
 * Main campus around the Green (OpenStreetMap's outline of the university). The map opens fitted
 * to it; fitting all of campus instead leaves buildings too small to make out on a phone.
 */
const START_BOUNDS: LatLngBoundsExpression = [
  [39.6744, -75.7592],
  [39.6858, -75.7448],
];

/**
 * How far players can pan: all of UD Newark, from North (Laird) Campus down to STAR Campus and
 * Delaware Stadium, plus a margin.
 */
const PAN_BOUNDS: LatLngBoundsExpression = [
  [39.655, -75.775],
  [39.702, -75.732],
];

/** Further out than 13 the campus is too small to aim at; 19 is the deepest OSM tile zoom. */
const MIN_ZOOM = 13;
const MAX_ZOOM = 19;

/** The pin from the Play button on Home, anchored at its tip. */
const pinIcon = divIcon({
  className: 'guess-map-pin',
  html: '<svg viewBox="0 0 60 76" aria-hidden="true"><path d="M30 76C30 76 0 46 0 30a30 30 0 0 1 60 0c0 16-30 46-30 46Z"/><circle cx="30" cy="30" r="10"/></svg>',
  iconSize: [30, 38],
  iconAnchor: [15, 38],
});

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
      <MapContainer
        className="guess-map-canvas"
        bounds={START_BOUNDS}
        maxBounds={PAN_BOUNDS}
        maxBoundsViscosity={1}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={MAX_ZOOM}
        />
        <PinOnClick onPlace={setPin} />
        {/* Not interactive, so a tap on the pin itself still moves it to the exact spot tapped. */}
        {pin && <Marker position={pin} icon={pinIcon} interactive={false} />}
      </MapContainer>
      <button
        type="button"
        className="guess-map-button"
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
