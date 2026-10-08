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
