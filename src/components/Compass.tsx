import { useCallback, useSyncExternalStore, type CSSProperties } from 'react';
import type { Viewer } from '@photo-sphere-viewer/core';
import {
  COMPASS_POINTS,
  bearingFacing,
  compassPoint,
  normalizeBearing,
  wholeDegrees,
  yawFacing,
} from '../compass';
import './Compass.css';

/** How long turning to face north takes, in milliseconds. */
const FACE_NORTH_MS = 600;

/**
 * The tape's marks: one every 15°, with the eight compass points named. They run from -180° to
 * 540°, so whatever the bearing (0 to 360), the tape has marks half a turn either side of it.
 */
const MARKS = Array.from({ length: 49 }, (_, i) => {
  const at = -180 + i * 15;
  const style = { '--at': at } as CSSProperties;
  if (at % 45 !== 0) return <span key={at} className="compass-tick" style={style} />;
  const { short } = COMPASS_POINTS[normalizeBearing(at) / 45];
  const kind = short === 'N' ? 'compass-north' : short.length > 1 ? 'compass-between' : '';
  return (
    <span key={at} className={`compass-point ${kind}`} style={style}>
      {short}
    </span>
  );
});

interface CompassProps {
  /** The viewer to follow and turn, once it exists. */
  viewer: Viewer | undefined;
  /** Bearing of the photo's centre, in degrees clockwise from true north. */
  heading: number;
  className?: string;
}

/**
 * Which way the player faces, as a strip of compass points that slides as they turn, with the
 * bearing in degrees under it. Clicking it turns the view to face north.
 */
export default function Compass({ viewer, heading, className }: CompassProps) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      viewer?.addEventListener('position-updated', onChange);
      return () => viewer?.removeEventListener('position-updated', onChange);
    },
    [viewer],
  );
  // The viewer opens on the photo's centre, so before it exists the player faces the heading.
  const yaw = useSyncExternalStore(subscribe, () => viewer?.getPosition().yaw ?? 0);

  const bearing = bearingFacing(heading, yaw);
  const degrees = wholeDegrees(bearing);
  const point = compassPoint(bearing);

  const faceNorth = () => {
    if (!viewer) return;
    const north = { yaw: yawFacing(heading, 0), pitch: viewer.getPosition().pitch };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) viewer.rotate(north);
    else viewer.animate({ ...north, speed: FACE_NORTH_MS });
  };

  return (
    <button
      type="button"
      className={className ? `compass ${className}` : 'compass'}
      onClick={faceNorth}
      aria-label={`Facing ${degrees}°, ${point.long}. Turn to face north.`}
      title="Face north"
    >
      <span className="compass-tape" aria-hidden="true">
        <span className="compass-strip" style={{ '--bearing': bearing } as CSSProperties}>
          {MARKS}
        </span>
      </span>
      <span className="compass-readout" aria-hidden="true">
        {degrees}° {point.short}
      </span>
    </button>
  );
}
