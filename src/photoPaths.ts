/**
 * Where a location's preview photo lives, from its full photo's path: `photos/north-green-mid.jpg`
 * -> `photos/preview/north-green-mid.jpg`. Shared by the app and the photo scripts.
 */
export function previewPath(image: string): string {
  const slash = image.lastIndexOf('/');
  return `${image.slice(0, slash + 1)}preview/${image.slice(slash + 1)}`;
}

/** One resolution of a tiled photo: its full width, cut into `cols` x `rows` square tiles. */
export interface TileLevel {
  width: number;
  cols: number;
  rows: number;
}

/**
 * Where one tile of a location's photo lives, from its full photo's path, the level's width, and
 * the tile's column and row: `photos/north-green-mid.jpg`, 8192, 3, 1 ->
 * `photos/tiles/north-green-mid/8192/3_1.jpg`. Shared by the app and the photo scripts.
 */
export function tilePath(image: string, width: number, col: number, row: number): string {
  return `${tileFolder(image)}/${width}/${col}_${row}.jpg`;
}

/** The folder holding all of a photo's tiles: `photos/tiles/north-green-mid`. */
export function tileFolder(image: string): string {
  const slash = image.lastIndexOf('/');
  const name = image.slice(slash + 1).replace(/\.[^.]+$/, '');
  return `${image.slice(0, slash + 1)}tiles/${name}`;
}
