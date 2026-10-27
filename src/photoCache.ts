/**
 * Photos downloaded ahead of time. The round result starts downloading the next round's photo, and
 * the game screen picks up that download, finished or not, instead of starting its own. Photos are
 * kept here rather than left to the browser's HTTP cache, which the server's headers decide.
 */

/** Photos kept: the round being played's photo and preview, and the next round's. */
const KEEP = 4;

/** Downloads a file, treating an HTTP error such as a 404 as a failure too. */
export async function download(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.blob();
}

export interface PhotoCache {
  /**
   * The photo's download: one already started or finished, or else a new one. A failed download
   * is forgotten, so asking again tries again.
   */
  load(url: string): Promise<Blob>;
  /** The photo, if it has finished downloading. */
  loaded(url: string): Blob | undefined;
}

interface Photo {
  download: Promise<Blob>;
  /** Set once the download finishes. */
  blob?: Blob;
}

/** Keeps the last `keep` photos asked for, downloading each with `fetchPhoto`. */
export function createPhotoCache(
  keep: number,
  fetchPhoto: (url: string) => Promise<Blob>,
): PhotoCache {
  // Least recently asked for first: a Map iterates in the order its keys were added.
  const photos = new Map<string, Photo>();

  function start(url: string): Photo {
    const photo: Photo = { download: fetchPhoto(url) };
    // Handling the failure here also keeps a failed preload, which nobody waits on, from being
    // reported as an uncaught error. Whoever does wait on the download still sees it fail.
    photo.download.then(
      (blob) => {
        photo.blob = blob;
      },
      () => {
        if (photos.get(url) === photo) photos.delete(url);
      },
    );
    return photo;
  }

  return {
    load(url) {
      const photo = photos.get(url) ?? start(url);
      // Re-adding moves it to the end, as the most recently asked for.
      photos.delete(url);
      photos.set(url, photo);
      for (const oldest of photos.keys()) {
        if (photos.size <= keep) break;
        photos.delete(oldest);
      }
      return photo.download;
    },

    loaded: (url) => photos.get(url)?.blob,
  };
}

const photos = createPhotoCache(KEEP, download);

/** Downloads a photo, or returns the download already under way or done. */
export function loadPhoto(url: string): Promise<Blob> {
  return photos.load(url);
}

/** The photo, if it has already downloaded, so it can be shown straight away. */
export function loadedPhoto(url: string): Blob | undefined {
  return photos.loaded(url);
}

/**
 * Starts downloading a photo to show later. A failure is ignored here: showing the photo asks
 * again, which tries again and reports it.
 */
export function preloadPhoto(url: string) {
  photos.load(url);
}
