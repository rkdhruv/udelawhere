import { latLngBounds, type FitBoundsOptions } from 'leaflet';
import { Marker, Polyline } from 'react-leaflet';
import type { LatLng } from '../scoring';
import CampusMap from './CampusMap';
import { answerPin, guessPin } from './pins';
import './ResultMap.css';

/**
 * Frames both pins with room for their heads, but stops at street level so a near-perfect guess
 * doesn't zoom in until the pins are all there is to see.
 */
const FIT_BOTH_PINS: FitBoundsOptions = { padding: [40, 40], maxZoom: 17 };

interface ResultMapProps {
  guess: LatLng;
  answer: LatLng;
}

/** Campus map with the player's guess, the true location, and a line between them. */
export default function ResultMap({ guess, answer }: ResultMapProps) {
  return (
    <figure className="result-map">
      <CampusMap bounds={latLngBounds([guess, answer])} boundsOptions={FIT_BOTH_PINS}>
        <Polyline
          positions={[guess, answer]}
          pathOptions={{ className: 'result-map-line' }}
          interactive={false}
        />
        <Marker position={guess} icon={guessPin} interactive={false} />
        <Marker position={answer} icon={answerPin} interactive={false} />
      </CampusMap>
      <figcaption>
        <ul className="result-map-legend">
          <li className="result-map-legend-guess">Your guess</li>
          <li className="result-map-legend-answer">Where the photo was taken</li>
        </ul>
      </figcaption>
    </figure>
  );
}
