import { useEffect, useEffectEvent, useRef } from 'react';
import type { Viewer } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import type { PhotoTiles } from '../locations';
import './PanoramaViewer.css';

interface PanoramaViewerProps {
  /** URL of an equirectangular (2:1) 360 photo, such as the ones in `public/photos/`. */
  src: string;
  /**
   * URL of a small copy of the same photo. If given, it is shown first and `src` replaces it once
   * downloaded, keeping the direction the player is looking in.
   */
  preview?: string;
  /**
   * The same photo cut into tiles at full resolution. If given, the viewer shows the preview (or
   * `src`) first, then loads only the tiles in view, at the detail the zoom needs, instead of `src`.
   */
  tiles?: PhotoTiles;
  className?: string;
  /**
   * Called with the viewer once it is created, for controls drawn outside it such as a compass,
   * and with undefined before it is destroyed. A yaw of 0 is the photo's centre, and yaw grows to
   * the right.
   */
  onViewerChange?: (viewer: Viewer | undefined) => void;
}

/**
 * A 360 photo the player can look around in: drag to turn, scroll or pinch to zoom. Shows a
 * progress ring while the photo (or its preview) downloads.
 */
export default function PanoramaViewer({
  src,
  preview,
  tiles,
  className,
  onViewerChange,
}: PanoramaViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // An effect event, so a new callback each render doesn't recreate the viewer.
  const viewerChanged = useEffectEvent((viewer: Viewer | undefined) => onViewerChange?.(viewer));

  useEffect(() => {
    let viewer: Viewer | undefined;
    let unmounted = false;
    let fullUrl: string | undefined;
    const download = new AbortController();

    // With a preview, fetch the full photo right away, alongside the viewer's code and the
    // preview, rather than after them. If it fails, the player keeps the preview. Tiles replace
    // the full photo.
    const full =
      preview && !tiles
        ? fetch(src, { signal: download.signal })
            .then((response) => {
              if (!response.ok) throw new Error(`${src}: HTTP ${response.status}`);
              return response.blob();
            })
            .catch((error: unknown) => {
              if (!download.signal.aborted) console.warn('Full photo failed to load', error);
              return null;
            })
        : Promise.resolve(null);

    // Imported here rather than at the top so the viewer and three.js (most of the app's code by
    // size) load with the first panorama, not with the home screen.
    Promise.all([
      import('@photo-sphere-viewer/core'),
      tiles ? import('@photo-sphere-viewer/equirectangular-tiles-adapter') : null,
    ]).then(([{ Viewer }, tilesAdapter]) => {
      if (unmounted) return;
      viewer = new Viewer({
        container: containerRef.current!,
        // Without tiles, the default adapter shows a single equirectangular photo.
        adapter: tilesAdapter?.EquirectangularTilesAdapter,
        // No navbar: its caption, description, and download buttons could give the spot away.
        navbar: false,
        loadingTxt: 'Loading photo…',
        // Open fully zoomed out, so the player sees as much of the spot as possible.
        defaultZoomLvl: 0,
      });
      viewerChanged(viewer);
      // Set here rather than in the options above so the promise can be caught. The viewer
      // already shows and logs a failed load; leaving mid-download also rejects, because three.js
      // reports the cancelled download as a network error rather than an abort.
      const panorama = tiles ? { baseUrl: preview ?? src, ...tiles } : (preview ?? src);
      const shown = viewer.setPanorama(panorama).catch(() => {});

      // Swap only once the preview has loaded or failed. Swapping earlier would cancel it, and a
      // download cancelled mid-transfer is reported as a failed load, whose error message then
      // covers the full photo.
      Promise.all([full, shown]).then(([blob]) => {
        if (!blob || unmounted) return;
        fullUrl = URL.createObjectURL(blob);
        // Without a position or zoom, and without the transition, the viewer swaps the texture in
        // place. A failed preview's error message is cleared.
        viewer!.setPanorama(fullUrl, { transition: false, showLoader: false }).catch(() => {});
      });
    });

    // Browsers cap how many WebGL contexts a page can hold, so free this one on unmount.
    return () => {
      unmounted = true;
      download.abort();
      if (viewer) viewerChanged(undefined);
      viewer?.destroy();
      if (fullUrl) URL.revokeObjectURL(fullUrl);
    };
  }, [src, preview, tiles]);

  return (
    <div
      ref={containerRef}
      className={className ? `panorama-viewer ${className}` : 'panorama-viewer'}
      role="img"
      aria-label="360° photo of the spot to guess. Drag to look around."
    />
  );
}
