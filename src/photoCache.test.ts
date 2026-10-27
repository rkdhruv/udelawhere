import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPhotoCache, download } from './photoCache';

interface Download {
  resolve: (blob: Blob) => void;
  reject: (error: Error) => void;
}

/** A stand-in for downloading that the test finishes or fails by hand, one URL at a time. */
function fakeDownloads() {
  const pending = new Map<string, Download>();
  const fetchPhoto = vi.fn(
    (url: string) =>
      new Promise<Blob>((resolve, reject) => {
        pending.set(url, { resolve, reject });
      }),
  );
  return {
    fetchPhoto,
    finish: (url: string) => pending.get(url)!.resolve(new Blob([url])),
    fail: (url: string) => pending.get(url)!.reject(new Error(`${url}: HTTP 404`)),
  };
}

/** Lets the cache see a download that has just finished or failed. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('createPhotoCache', () => {
  it('downloads a photo once, however often it is asked for', async () => {
    const { fetchPhoto, finish } = fakeDownloads();
    const cache = createPhotoCache(4, fetchPhoto);

    const first = cache.load('a.jpg');
    const second = cache.load('a.jpg');
    finish('a.jpg');

    expect(await first).toBe(await second);
    expect(await cache.load('a.jpg')).toBe(await first);
    expect(fetchPhoto).toHaveBeenCalledTimes(1);
  });

  it('has the photo ready only once it has downloaded', async () => {
    const { fetchPhoto, finish } = fakeDownloads();
    const cache = createPhotoCache(4, fetchPhoto);

    expect(cache.loaded('a.jpg')).toBeUndefined();
    const photo = cache.load('a.jpg');
    expect(cache.loaded('a.jpg')).toBeUndefined();
    finish('a.jpg');
    const blob = await photo;
    expect(cache.loaded('a.jpg')).toBe(blob);
  });

  it('reports a failed download, then tries again when asked again', async () => {
    const { fetchPhoto, fail, finish } = fakeDownloads();
    const cache = createPhotoCache(4, fetchPhoto);

    const failed = cache.load('a.jpg');
    fail('a.jpg');
    await expect(failed).rejects.toThrow('HTTP 404');
    expect(cache.loaded('a.jpg')).toBeUndefined();

    const retried = cache.load('a.jpg');
    finish('a.jpg');
    await expect(retried).resolves.toBeInstanceOf(Blob);
    expect(fetchPhoto).toHaveBeenCalledTimes(2);
  });

  // Vitest fails the run on an unhandled rejection, so this also checks that none is raised.
  it('lets a preload fail with nobody waiting on it', async () => {
    const { fetchPhoto, fail } = fakeDownloads();
    const cache = createPhotoCache(4, fetchPhoto);

    void cache.load('a.jpg');
    fail('a.jpg');
    await settle();
    expect(cache.loaded('a.jpg')).toBeUndefined();
  });

  it('keeps only the photos asked for most recently', async () => {
    const { fetchPhoto, finish } = fakeDownloads();
    const cache = createPhotoCache(2, fetchPhoto);

    for (const url of ['a.jpg', 'b.jpg']) {
      void cache.load(url);
      finish(url);
    }
    await settle();
    // Asking for a.jpg again makes b.jpg the oldest, so c.jpg pushes b.jpg out.
    void cache.load('a.jpg');
    void cache.load('c.jpg');

    expect(cache.loaded('a.jpg')).toBeInstanceOf(Blob);
    expect(cache.loaded('b.jpg')).toBeUndefined();
    void cache.load('b.jpg');
    expect(fetchPhoto.mock.calls.map(([url]) => url)).toEqual(['a.jpg', 'b.jpg', 'c.jpg', 'b.jpg']);
  });
});

describe('download', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the file', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('jpeg bytes')));
    expect(await (await download('a.jpg')).text()).toBe('jpeg bytes');
  });

  it('fails on an HTTP error, not only a network one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Not found', { status: 404 })));
    await expect(download('a.jpg')).rejects.toThrow('a.jpg: HTTP 404');
  });
});
