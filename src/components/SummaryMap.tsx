import { latLngBounds, type FitBoundsOptions } from 'leaflet';
import { Fragment, memo, useMemo } from 'react';
import { Marker, Polyline } from 'react-leaflet';
import type { RoundRecord } from '../game';
import CampusMap from './CampusMap';
import { PIN_PATH, guessPin, numberedAnswerPin } from './pins';
import './SummaryMap.css';

/** Frames every pin with room for their heads, like the round result map. */
const FIT_ALL_ROUNDS: FitBoundsOptions = { padding: [40, 40], maxZoom: 17 };

/** Lifts the numbered pins above the guesses, so a nearby guess never hides a round's number. */
const ABOVE_GUESSES = 1000;

/** A small copy of a map pin for the legend, styled by the same CampusMap.css rules. */
function LegendPin({ variant }: { variant: 'guess' | 'answer' }) {
  return (
    <span className={`map-pin map-pin-${variant} summary-map-legend-pin`}>
      <svg viewBox="0 0 60 76" aria-hidden="true">
        <path d={PIN_PATH} />
        <circle cx="30" cy="30" r="10" />
      </svg>
    </span>
  );
}

interface SummaryMapProps {
  rounds: readonly RoundRecord[];
}

/**
 * Campus map with every round at once: each guess, each true location numbered by round, and a
 * line between them. Memoized because the summary re-renders every frame while its numbers count
 * up, and new icons would make Leaflet redraw every pin each time.
 */
function SummaryMap({ rounds }: SummaryMapProps) {
  const bounds = useMemo(
    () => latLngBounds(rounds.flatMap((round) => [round.guess, round.actual])),
    [rounds],
  );
  const answerPins = useMemo(() => rounds.map((_, i) => numberedAnswerPin(i + 1)), [rounds]);

  return (
    <figure className="summary-map">
      <CampusMap bounds={bounds} boundsOptions={FIT_ALL_ROUNDS}>
        {rounds.map((round, i) => (
          <Fragment key={round.locationId}>
            <Polyline
              positions={[round.guess, round.actual]}
              pathOptions={{ className: 'summary-map-line' }}
              interactive={false}
            />
            <Marker position={round.guess} icon={guessPin} interactive={false} />
            <Marker
              position={round.actual}
              icon={answerPins[i]}
              zIndexOffset={ABOVE_GUESSES}
              interactive={false}
            />
          </Fragment>
        ))}
      </CampusMap>
      <figcaption>
        <ul className="summary-map-legend">
          <li>
            <LegendPin variant="guess" />
            Your guesses
          </li>
          <li>
            <LegendPin variant="answer" />
            Where each photo was taken, by round
          </li>
        </ul>
      </figcaption>
    </figure>
  );
}

export default memo(SummaryMap);
