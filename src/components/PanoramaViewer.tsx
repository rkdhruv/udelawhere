import { useEffect, useRef, useState } from 'react';
import type { PanoramaOptions, Viewer } from '@photo-sphere-viewer/core';
import '@photo-sphere-viewer/core/index.css';
import { loadedPhoto, loadPhoto } from '../photoCache';
import './PanoramaViewer.css';

interface PanoramaViewerProps {
  /** URL of an equirectangular (2:1) 360 photo, such as the ones in `public/photos/`. */
  src: string;
  /**
   * URL of a small copy of the same photo. If given, it is shown first and `src` replaces it once
   * downloaded, keeping the direction the player is looking in.
   */
  preview?: string;
  className?: string;
}

/** How far loading has got. */
interface LoadState {
  /** Which photo is on screen. */
  shown: 'nothing' | 'preview' | 'full';
  /**
   * Set once the photo still to come has failed to load, or the viewer's own code has, which
   * takes a page reload to try again: browsers can remember a failed import until then.
   */
  failed?: 'photo' | 'viewer';
}

let webGL2: boolean | undefined;

/** Whether the browser can run the viewer, which draws with WebGL 2. Checked once per page. */
function supportsWebGL(): boolean {
  if (webGL2 === undefined) {
    try {
      const context = document.createElement('canvas').getContext('webgl2');
      webGL2 = context !== null;
      // Browsers cap how many WebGL contexts a page can hold, so free this one.
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webGL2 = false;
    }
  }
  return webGL2;
}

/**
 * A 360 photo the player can look around in: drag to turn, scroll or pinch to zoom. Shows a
 * loading indicator until the photo (or its preview) is on screen, a message with Retry if it
 * fails to load, and a message instead of the viewer in browsers without WebGL 2.
 */
export default function PanoramaViewer(props: PanoramaViewerProps) {
  // Each attempt gets a fresh viewer and state; Retry starts another.
  const [attempt, setAttempt] = useState(0);
  return (
    <Panorama key={`${props.src} ${attempt}`} {...props} onRetry={() => setAttempt((n) => n + 1)} />
  );
}

/** One attempt at showing the photo, with a viewer of its own. */
function Panorama({
  src,
  preview,
  className,
  onRetry,
}: PanoramaViewerProps & { onRetry: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webGL] = useState(supportsWebGL);
  const [{ shown, failed }, setState] = useState<LoadState>({ shown: 'nothing' });

  useEffect(() => {
    if (!webGL) return;
    let viewer: Viewer | undefined;
    let unmounted = false;
    const objectUrls: string[] = [];
    const update = (state: LoadState) => {
      if (!unmounted) setState(state);
    };
    const warn = (what: string, error: unknown) => {
      if (!unmounted) console.warn(`${what} failed to load`, error);
    };

    // Start downloading right away, alongside the viewer's code, rather than after it. A full photo
    // that is already here (downloaded during the last round's result) needs no preview.
    const previewPhoto = preview && !loadedPhoto(src) ? loadPhoto(preview) : undefined;
    const full = loadPhoto(src);

    /** Puts a downloaded photo on screen, settling once it shows or fails to. */
    async function show(photo: Promise<Blob>, options?: PanoramaOptions) {
      const blob = await photo;
      if (unmounted) return;
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      await viewer!.setPanorama(url, options);
    }

    async function load() {
      try {
        // Imported here rather than at the top so the viewer and three.js (most of the app's code
        // by size) load with the first panorama, not with the home screen.
        const { Viewer } = await import('@photo-sphere-viewer/core');
        if (unmounted) return;
        viewer = new Viewer({
          container: containerRef.current!,
          // No navbar: its caption, description, and download buttons could give the spot away.
          navbar: false,
          // Open fully zoomed out, so the player sees as much of the spot as possible.
          defaultZoomLvl: 0,
        });
      } catch (error) {
        warn('360 viewer', error);
        update({ shown: 'nothing', failed: 'viewer' });
        return;
      }

      let shown: LoadState['shown'] = 'nothing';
      if (previewPhoto) {
        try {
          await show(previewPhoto);
          shown = 'preview';
          update({ shown });
        } catch (error) {
          // The full photo may still come.
          warn('Preview photo', error);
        }
      }

      // Swap only once the preview has loaded or failed. Swapping earlier would cancel it, and a
      // download cancelled mid-transfer is reported as a failed load, whose error message then
      // covers the full photo.
      try {
        // Without a position or zoom, and without the transition, the viewer swaps the texture in
        // place. A failed preview's error message is cleared.
        await show(full, { transition: false, showLoader: false });
        update({ shown: 'full' });
      } catch (error) {
        warn('Photo', error);
        update({ shown, failed: 'photo' });
      }
    }

    void load();

    // Browsers cap how many WebGL contexts a page can hold, so free this one on unmount.
    return () => {
      unmounted = true;
      viewer?.destroy();
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [webGL, src, preview]);

  return (
    <div className={className ? `panorama-viewer ${className}` : 'panorama-viewer'}>
      <div
        ref={containerRef}
        className="panorama-viewer-canvas"
        role="img"
        aria-label="360° photo of the spot to guess. Drag to look around."
      />
      <LoadStatus
        webGL={webGL}
        shown={shown}
        failed={failed}
        // The game survives a page reload, so retrying the viewer's code with one loses nothing.
        onRetry={failed === 'viewer' ? () => window.location.reload() : onRetry}
      />
    </div>
  );
}

/**
 * What covers the viewer while it has nothing to show, or the note in its corner while it shows
 * only the preview.
 */
function LoadStatus({
  webGL,
  shown,
  failed,
  onRetry,
}: LoadState & { webGL: boolean; onRetry: () => void }) {
  if (!webGL) {
    return (
      <div className="panorama-viewer-message" role="alert">
        <p className="panorama-viewer-title">Your browser can't show 360° photos</p>
        <p>
          The game needs WebGL 2, which is turned off or not supported here. Turn on hardware
          acceleration in your browser's settings, or try another browser.
        </p>
      </div>
    );
  }

  if (shown === 'nothing') {
    return failed ? (
      <div className="panorama-viewer-message" role="alert">
        <p className="panorama-viewer-title">This photo didn't load</p>
        <p>Check your connection, then try again.</p>
        <button type="button" className="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    ) : (
      <div className="panorama-viewer-message panorama-viewer-loading" role="status">
        <span className="panorama-viewer-spinner" aria-hidden="true" />
        <p>Loading photo…</p>
      </div>
    );
  }

  if (shown === 'preview') {
    return failed ? (
      <p className="panorama-viewer-note" role="alert">
        The full-size photo didn't load.
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </p>
    ) : (
      <p className="panorama-viewer-note" role="status">
        <span className="panorama-viewer-spinner" aria-hidden="true" />
        Loading full-size photo…
      </p>
    );
  }

  return null;
}
