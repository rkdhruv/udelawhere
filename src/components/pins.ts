import { divIcon } from 'leaflet';

/** The pin from the Play button on Home as a map marker, anchored at its tip. Styled in CampusMap.css. */
function pinIcon(variant: 'guess' | 'answer') {
  return divIcon({
    className: `map-pin map-pin-${variant}`,
    html: '<svg viewBox="0 0 60 76" aria-hidden="true"><path d="M30 76C30 76 0 46 0 30a30 30 0 0 1 60 0c0 16-30 46-30 46Z"/><circle cx="30" cy="30" r="10"/></svg>',
    iconSize: [30, 38],
    iconAnchor: [15, 38],
  });
}

/** Where the player guessed. */
export const guessPin = pinIcon('guess');

/** Where the photo was actually taken. */
export const answerPin = pinIcon('answer');
