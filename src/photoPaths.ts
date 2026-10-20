/**
 * Where a location's preview photo lives, from its full photo's path: `photos/north-green-mid.jpg`
 * -> `photos/preview/north-green-mid.jpg`. Shared by the app and the photo scripts.
 */
export function previewPath(image: string): string {
  const slash = image.lastIndexOf('/');
  return `${image.slice(0, slash + 1)}preview/${image.slice(slash + 1)}`;
}
