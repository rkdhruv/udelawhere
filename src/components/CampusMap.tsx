import type { ReactNode } from 'react';
import type { FitBoundsOptions, LatLngBoundsExpression } from 'leaflet';
import { MapContainer, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import './CampusMap.css';

/**
 * Main campus around the Green (OpenStreetMap's outline of the university), where maps open by
 * default. Fitting all of campus instead leaves buildings too small to make out on a phone.
 */
const MAIN_CAMPUS: LatLngBoundsExpression = [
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

interface CampusMapProps {
  /** Area the map opens fitted to. Defaults to the main campus. */
  bounds?: LatLngBoundsExpression;
  boundsOptions?: FitBoundsOptions;
  className?: string;
  /** Pins, lines, and click handlers drawn on the map. */
  children?: ReactNode;
}

/** OpenStreetMap of the UD Newark campus that players can't pan away from. */
export default function CampusMap({
  bounds = MAIN_CAMPUS,
  boundsOptions,
  className,
  children,
}: CampusMapProps) {
  return (
    <MapContainer
      className={className ? `campus-map ${className}` : 'campus-map'}
      bounds={bounds}
      boundsOptions={boundsOptions}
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
      {children}
    </MapContainer>
  );
}
