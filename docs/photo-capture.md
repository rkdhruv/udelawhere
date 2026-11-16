# Capturing 360 photos

The game depends on each photo carrying accurate GPS coordinates in its metadata (EXIF/XMP).
A photo without coordinates cannot be scored, so check before you leave the spot.

## Before you go out

- Turn on location services for the camera app (or pair the 360 camera with the phone app so it
  can tag GPS).
- Wait for a GPS fix outdoors before the first shot. The first photo after turning the camera on
  is the most likely to be mis-tagged.

## Taking the shot

- Hold the camera level, at roughly eye height, away from your body (a monopod helps).
- Allow location access, so the photo records which way true north is. The game's compass needs
  it. Orb leaves the heading out of `pano.jpg` when the compass was disturbed (steel and wiring,
  mostly indoors), and the game then shows no compass for that spot.
- Avoid capturing faces, license plates, or screens up close.
- Take two shots per spot so there is a backup.

## Indoor locations

GPS is unreliable indoors. For indoor shots, record the coordinates by hand (drop a pin on a map)
and mark the location as `"indoor": true` so the coordinates can be corrected manually.

## After capture

- Keep the original files. Messaging apps, GitHub/GitLab uploads, and some cloud uploads strip
  metadata, so transfer by cable, AirDrop, or a shared drive folder instead.
- Put working copies in `photos/` locally, named after the spot (e.g. `memorial-hall-steps.jpg`).
  This folder is ignored by git because 360 images are large.
- Run `npm run photos:locations` and `npm run photos:web`, then commit `data/locations.json` and
  `public/photos/` (see "Adding photos" in the README).
- If a photo has no GPS (or is indoors), add its entry to `data/locations.json` by hand, following
  `data/locations.example.json`. The script keeps hand-entered coordinates.

## Entering a heading by hand

`heading` is the compass bearing, in degrees clockwise from true north, that the horizontal centre
of the panorama faces. If `npm run photos:locations` warns that a photo has none, measure it:

1. Open the original photo flat, as the 2:1 image, and pick a landmark on its vertical centre line
   that is easy to find on a map: a building corner, a door, a lamp post.
2. On a satellite map, find where the photo was taken and that landmark, and measure the bearing
   from the one to the other. Google Earth's ruler shows it as the heading.
3. If the landmark is off the centre line, a landmark `x` pixels right of it in a `W`-pixel-wide
   photo is `x / W × 360`° to the right, so subtract that (add it for one to the left).
4. Enter the result as `heading`. The script never overwrites it. Check it in the game: turn to
   face the landmark, and the compass should read the bearing you measured.
