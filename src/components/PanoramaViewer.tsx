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

/** What the browser lacks to run the viewer, if anything. */
type Missing = 'webgl' | 'storage' | null;

let checked: Missing | undefined;

/** What the browser lacks to run the viewer. Checked once per page, before its code downloads. */
function missingForViewer(): Missing {
  checked ??= !hasWebGL2() ? 'webgl' : !hasLocalStorage() ? 'storage' : null;
  return checked;
}

/** The viewer draws with WebGL 2. */
function hasWebGL2(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    // Browsers cap how many WebGL contexts a page can hold, so free this one.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

/**
 * The viewer reads localStorage as it starts, and can't start where reading it throws, as it does
 * in browsers set to block site data.
 */
function hasLocalStorage(): boolean {
  try {
    return window.localStorage !== null;
  } catch {
    return false;
  }
}

/**
 * A 360 photo the player can look around in: drag to turn, scroll or pinch to zoom. Shows a
 * loading indicator until the photo (or its preview) is on screen, a message with Retry if it
 * fails to load, and a message instead of the viewer in browsers that can't run it.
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
  const [missing] = useState(missingForViewer);
  const [{ shown, failed }, setState] = useState<LoadState>({ shown: 'nothing' });

  useEffect(() => {
    if (missing) return;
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
        const { SYSTEM, Viewer } = await import('@photo-sphere-viewer/core');
        if (unmounted) return;
        viewer = new Viewer({
          container: containerRef.current!,
          // No navbar: its caption, description, and download buttons could give the spot away.
          navbar: false,
          // Open fully zoomed out, so the player sees as much of the spot as possible.
          defaultZoomLvl: 0,
        });
        // A viewer that finds it can't run in this browser stops short of starting, and showing a
        // photo in it would throw. missingForViewer should have caught that already.
        if (!SYSTEM.loaded) throw new Error('The 360 viewer could not start in this browser');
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
  }, [missing, src, preview]);

  return (
    <div className={className ? `panorama-viewer ${className}` : 'panorama-viewer'}>
      <div
        ref={containerRef}
        className="panorama-viewer-canvas"
        role="img"
        aria-label="360° photo of the spot to guess. Drag to look around."
      />
      <LoadStatus
        missing={missing}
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
  missing,
  shown,
  failed,
  onRetry,
}: LoadState & { missing: Missing; onRetry: () => void }) {
  if (missing === 'webgl') {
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

  if (missing === 'storage') {
    return (
      <div className="panorama-viewer-message" role="alert">
        <p className="panorama-viewer-title">The 360° viewer can't start</p>
        <p>
          Your browser is blocking this site from storing data, which the viewer needs. Allow
          cookies and site data for this site, then reload the page.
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
