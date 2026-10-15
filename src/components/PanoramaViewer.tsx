import { useEffect, useRef } from 'react';
import type { Viewer } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import './PanoramaViewer.css';

interface PanoramaViewerProps {
  /** URL of an equirectangular (2:1) 360 photo, such as the ones in `public/photos/`. */
  src: string;
  className?: string;
}

/**
 * A 360 photo the player can look around in: drag to turn, scroll or pinch to zoom. Shows a
 * progress ring while the photo downloads.
 */
export default function PanoramaViewer({ src, className }: PanoramaViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let viewer: Viewer | undefined;
    let unmounted = false;

    // Imported here rather than at the top so the viewer and three.js (most of the app's code by
    // size) load with the first panorama, not with the home screen.
    import('@photo-sphere-viewer/core').then(({ Viewer }) => {
      if (unmounted) return;
      viewer = new Viewer({
        container: containerRef.current!,
        // No navbar: its caption, description, and download buttons could give the spot away.
        navbar: false,
        loadingTxt: 'Loading photo…',
        // Open fully zoomed out, so the player sees as much of the spot as possible.
        defaultZoomLvl: 0,
      });
      // Set here rather than in the options above so the promise can be caught. The viewer
      // already shows and logs a failed load; leaving mid-download also rejects, because three.js
      // reports the cancelled download as a network error rather than an abort.
      viewer.setPanorama(src).catch(() => {});
    });

    // Browsers cap how many WebGL contexts a page can hold, so free this one on unmount.
    return () => {
      unmounted = true;
      viewer?.destroy();
    };
  }, [src]);

  return (
    <div
      ref={containerRef}
      className={className ? `panorama-viewer ${className}` : 'panorama-viewer'}
      role="img"
      aria-label="360° photo of the spot to guess. Drag to look around."
    />
  );
}
