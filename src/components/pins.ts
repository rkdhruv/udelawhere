import { divIcon } from 'leaflet';

/** Outline of the pin in a 60 x 76 viewBox, tip at the bottom center. */
export const PIN_PATH = 'M30 76C30 76 0 46 0 30a30 30 0 0 1 60 0c0 16-30 46-30 46Z';

/**
 * The pin from the Play button on Home as a map marker, anchored at its tip. Styled in CampusMap.css.
 * A `label` (such as a round number) replaces the dot in its head.
 */
function pinIcon(variant: 'guess' | 'answer', label?: number) {
  const head =
    label === undefined
      ? '<circle cx="30" cy="30" r="10"/>'
      : `<circle cx="30" cy="30" r="18"/><text x="30" y="31">${label}</text>`;
  return divIcon({
    className: `map-pin map-pin-${variant}`,
    html: `<svg viewBox="0 0 60 76" aria-hidden="true"><path d="${PIN_PATH}"/>${head}</svg>`,
    iconSize: [30, 38],
    iconAnchor: [15, 38],
  });
}

/** Where the player guessed. */
export const guessPin = pinIcon('guess');

/** Where the photo was actually taken. */
export const answerPin = pinIcon('answer');

/** Where the photo was actually taken, numbered to match a list of rounds. */
export const numberedAnswerPin = (round: number) => pinIcon('answer', round);
