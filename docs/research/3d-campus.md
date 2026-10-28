# Lidar builds the campus; iPhones dress it

The team can plausibly build a walkable UD campus with bunny hopping, but Orb's panoramas can't be its geometry. The geometry should come from Delaware's free 2023 aerial lidar and from OpenStreetMap. The iPhones should supply the photoreal look, and only for a few hero areas. Every Orb capture rotates the phone about the lens, so it has no parallax to triangulate from. The most any tool can get from one is a depth "bubble" from a metric panorama-depth model such as Depth Any Panoramas, or an AI-generated world from World Labs Marble or Matrix-3D. Either holds up only from tens of centimetres to a few metres around where the phone stood. Real 3D needs a moving camera. All three of the team's phones (the 14, 15 and 18 Pro Max) have LiDAR and ARKit, so an Orb "walk mode" that records video, 6-DoF poses, depth and GPS could feed COLMAP and Gaussian-splat trainers on the NVIDIA desktop. Scale is the hard limit. The best-documented walked campus reconstruction used 22,042 images and eleven chunks of about 3 GPU-hours each to cover 55,000 m². Scaled up, that means hundreds of thousands of images per square kilometre: photographing all of UD is out of reach, but one quad is not. The movement code is a second reason to keep scans for looks only. Source movement re-reads the ground normal and clips velocity every tick, so a noisy scanned floor loses speed and breaks bunny hops. The lidar (4.21 cm vertical error) plus OSM building outlines gives the clean flat surfaces the movement code needs. That stack fits UDelaWhere: three.js (already in the app through photo-sphere-viewer), a splat renderer such as Spark or PlayCanvas, and a Source movement loop rewritten from its published description. A CS2 Workshop map would give authentic movement for free, but it can't show splats, needs Windows-only tools, and can't live inside the web game.

## Orb's panoramas give per-spot bubbles, not a campus

Orb is built to avoid exactly what 3D reconstruction needs. Its guided capture rotates the phone around the lens for 15 ultra-wide shots (about 44 with the 1× lens), and its stitcher solves only for rotations. That works because every ray passes through one centre (`orb/README.md`). Structure-from-motion needs the opposite. COLMAP's capture guide says "Do not take images from the same location by only rotating the camera", and asks for every point to appear in at least three images taken from different viewpoints ([COLMAP tutorial](https://colmap.github.io/tutorial.html)). The photogrammetry literature calls Orb's setup an "ideal panoramic camera". It gets 3D only from multi-station panoramas, meaning panoramas taken at several different spots ([Geomatics, 2015](https://yadda.icm.edu.pl/baztech/element/bwmeta1.element.baztech-6ac650a3-cfd6-47bb-af62-1736dad7f3eb/c/geom_2015_9_2_51.pdf); [ISPRS Archives, 2019](https://isprs-archives.copernicus.org/articles/XLII-2-W9/87/2019/)).

**The panoramas the team has already shot for the game, single stations scattered around campus, contain no geometry that can be triangulated.** Two things in them still matter. Each capture folder keeps the raw per-shot HEICs with their device-to-world rotations, and each capture has a GPS fix. One catch for later alignment: since Orb switched to a gyroscope-only reference frame (commit e7c0d44), its panoramas are level with gravity but face an arbitrary direction. Placing them on a shared campus map will therefore need either image matching or a compass reading logged separately from the stitch.

### One panorama: learned depth or invented content

From a single panorama, depth can only be estimated by a learned model, and those models have improved quickly this past year:

- **Depth Any Panoramas (DAP, CVPR 2026)** gives metric depth. It was trained on about 2 million panoramas, about 1.45 million of them outdoor ([arXiv 2512.16913](https://arxiv.org/abs/2512.16913); [CVPR 2026 paper](https://openaccess.thecvf.com/content/CVPR2026/papers/Lin_Depth_Any_Panoramas_A_Foundation_Model_for_Panoramic_Depth_Estimation_CVPR_2026_paper.pdf)).
- **DA360** gives depth that is correct up to an unknown scale. Its authors show that the older Depth Anything V2 and PanDA outputs, which are off by an unknown scale and offset, "cannot produce usable 3D point clouds" ([arXiv 2512.22819](https://arxiv.org/html/2512.22819)).
- **Licences:** DAP and DA360 are MIT-licensed. UniK3D, another strong spherical model, is non-commercial ([SPAG-4D](https://github.com/cedarconnor/SPAG4d); [UniK3D](https://github.com/lpiccinelli-eth/UniK3D)).
- **SPAG-4D** is an open-source tool that turns a panorama into Gaussian splats with any of these models, in 6 GB of VRAM with DAP or DA360. It warns that a single viewpoint "produces Gaussians with structural holes" behind every object, and its test baseline for new views is only "0.2 m forward / 0.1 m rotate radius" ([SPAG-4D](https://github.com/cedarconnor/SPAG4d)).
- **Apple's SHARP** makes metric splats from one photo in under a second. It targets only "nearby views", and its weights are licensed for research only, which rules out "use in any commercial product or service" ([arXiv 2512.10685](https://arxiv.org/abs/2512.10685); [LICENSE_MODEL](https://raw.githubusercontent.com/apple/ml-sharp/main/LICENSE_MODEL)).

A depth bubble works as a skybox, as a backdrop behind real geometry, or as a small "lean around" effect at a GeoGuessr guess point. It isn't a level.

Generative world models go further by inventing what the panorama can't see. **World Labs' Marble accepts exactly what Orb produces, a full 360° equirectangular panorama at "exactly 2:1", and returns a world in about five minutes** ([Marble pano guide](https://docs.worldlabs.ai/marble/create/prompt-guides/pano-prompt.md); [Marble docs](https://docs.worldlabs.ai/)). Its exports are ready for a game engine ([Marble export specs](https://docs.worldlabs.ai/marble/export/specs.md)):

- about 2 million splats as SPZ or PLY;
- a 100–200k-triangle collision mesh (GLB), "optimized for simple physics calculations";
- on the Pro plan, a textured mesh of about 600k triangles.

World Labs also publishes an open-source three.js template that combines Spark splat rendering, a Rapier character controller and a Marble collision mesh ([World Labs showcase](https://www.worldlabs.ai/labs/showcase/third-person-controller)). Teleport, the iOS 360° camera app that Orb's README compares itself to, already offers a one-tap "360° photo to walkable world" feature built on Marble ([Teleport showcase](https://www.worldlabs.ai/labs/showcase/teleport)).

The limits are the same as for the depth models, with more polish:

- **One world per panorama.** "Multiple panoramas cannot be uploaded together", so each Orb spot becomes its own world, and joining them is manual work.
- **Small playable area and rough collisions.** A September 2026 hands-on test could "move around a small area with reasonable accuracy", but found mesh results "of poor quality" and collisions "strange" ([design4real](https://design4real.de/en/world-labs-marble-practical-test/)). Marble's Unity guide warns that objects can fall through the floor even with the collision mesh attached ([Marble Unity export](https://docs.worldlabs.ai/marble/export/gaussian-splat/unity)).
- **Plan and terms.** Exports need at least the $20 Standard plan, free-tier outputs belong to World Labs, and users must be 18 or older. Commercial rights are unclear: the Terms of Service give paid users ownership, but the billing page lists "commercial rights" only under the $35 Pro plan ([Marble billing](https://docs.worldlabs.ai/marble/support/account-billing); [World Labs ToS](https://www.worldlabs.ai/terms-of-service)).
- **Service continuity.** On 28 September 2026, AMD agreed to buy World Labs for about $8.2 billion. The announcement said nothing about whether Marble's API continues ([Next Platform](https://www.nextplatform.com/ai/2026/09/29/amd-buys-world-labs-for-82-billion-to-get-ai-model-cred/5299801); [Beri](https://www.beri.net/article/amd-world-labs-acquisition-marble-world-api-continuity-world-model-hardware-lock-in)), so anything the team generates should be exported and kept.

Open-weight alternatives exist, but they need more hardware or have awkward licences:

- **Skywork's Matrix-3D (MIT)** accepts your own panorama, generates a panoramic video along a path you choose, and reconstructs a splat file from it. It has low-VRAM modes needing 12–19 GB and takes about an hour per 720p video on an A800. It produces no collision geometry and was trained on synthetic data ([Matrix-3D](https://github.com/SkyworkAI/Matrix-3D); [HF paper page](https://huggingface.co/papers/2508.08086)).
- **Tencent's HY-World 2.0** claims results comparable to Marble and includes mesh extraction. Full world generation reportedly needs at least four GPUs (the reference setup is eight H20s) ([arXiv 2604.14268](https://arxiv.org/abs/2604.14268); [Clore docs](https://docs.clore.ai/guides/3d-generation/hunyuan-world-2)). Tencent's licences exclude the EU, UK and South Korea, which is a problem for a public website ([HF model card](https://huggingface.co/tencent/HY-World-2.0); [HunyuanWorld licence](https://raw.githubusercontent.com/Tencent-Hunyuan/HunyuanWorld-1.0/main/LICENSE)).
- **Genie 3, Odyssey-2 and Runway GWM-1** generate only video and export no geometry ([Nameframe](https://getnameframe.com/questions/can-ai-generate-3d-environments)).

### Many panoramas: a standard reconstruction problem, if the spots are close

Several Orb panoramas taken a few metres apart are a different matter. Together they form a standard multi-station 360° structure-from-motion problem, and current tools accept them directly:

- **COLMAP 4.1.0** added native equirectangular camera models. They are faster but "less accurate than perspective rendering" ([COLMAP 4.1.0](https://radiancefields.com/colmap-4.1.0-ships-caspar-gpu-bundle-adjustment-and-native-360-reconstruction)).
- **COLMAP's `panorama_sfm` script** renders each panorama into a cubemap-style set of virtual cameras and treats them as one rig ([COLMAP rig docs](https://colmap.github.io/rigs.html)).
- **COLMAP 4.2.0** added three relevant features ([COLMAP 4.2.0](https://radiancefields.com/colmap-4.2.0-adds-multi-component-global-mapping-and-loma-learned-matching)):
  - a matching error measure designed for spherical cameras;
  - DEGENSAC, which helps in scenes dominated by flat facades;
  - a global mapper that returns disconnected clusters as separate models instead of dropping them.
- **Other tools:** OpenSfM reads the GPano metadata that Orb already writes, and RealityScan 2.2 and Metashape both have 360° workflows ([OpenSfM docs](https://opensfm.readthedocs.io/en/latest/using.html); [Digital Production](https://digitalproduction.com/2026/06/26/realityscan-2-2-widens-gpu-support/); [Qiita guide](https://qiita.com/kotohibi/items/998f73c5c5e210a02dbf)).

Orb's raw shots can also go into COLMAP as a "rig", meaning a set of cameras with fixed relative poses, using Orb's recorded rotations as those poses. The shots are hand-held and taken one after another rather than all at once, so the safer path is the one COLMAP documents for rigs with unknown poses ([COLMAP rig docs](https://colmap.github.io/rigs.html)):

1. Reconstruct without the rig.
2. Let `rig_configurator` average the relative poses.
3. Run bundle adjustment with the rig.

No source gives a maximum spacing between stations. A reasonable first test is a station every 2–5 m along walkways, so that every point on a facade is seen from at least three stations. At 15 shots per station, that means hundreds of stations per quad, which makes a continuous walking capture the more efficient tool. Feed-forward panorama models such as Splatter-360 were trained only on indoor datasets ([arXiv 2412.06250](https://arxiv.org/pdf/2412.06250)).

| Route from Orb data                              | Output                                                           | How far a player can move                     | Hardware     | Licence and cost |
| ------------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------- | ------------ | ---------------- |
| One panorama → DAP or DA360 depth (SPAG-4D)      | Splats projected from estimated depth, with holes behind objects | ~0.1–0.2 m (the tested baseline)              | 6 GB+ GPU    | MIT              |
| One panorama → SHARP                             | Metric splats with little fill-in                                | "Nearby views"                                | 8 GB+ GPU    | Research only    |
| One panorama → Marble                            | ~2M splats plus a 100–200k-triangle collision mesh               | "Small area"; no figure in metres published   | Cloud        | $20+/month, 18+  |
| One panorama → Matrix-3D                         | Splats along a generated path                                    | Along that path; off-path content is invented | 12–19 GB GPU | MIT              |
| Panorama stations every few metres → COLMAP 4.1+ | Real multi-view geometry                                         | Anywhere the stations cover                   | Desktop GPU  | BSD              |
| The existing scattered library                   | Bubbles only                                                     | One spot each                                 | —            | —                |

## A walk mode in Orb would turn three iPhones into survey tools

The team's phones are better capture devices than the generative route needs:

- **All three** have a LiDAR scanner, a 48 MP 24 mm main camera, a 13 mm 120° ultra-wide camera and dual-frequency GPS ([14 Pro Max specs](https://support.apple.com/en-us/111846); [15 Pro Max specs](https://support.apple.com/en-us/111828); [18 Pro specs](https://www.apple.com/iphone-18-pro/specs/)).
- **The iPhone 18 Pro Max is the strongest** ([18 Pro specs](https://www.apple.com/iphone-18-pro/specs/); [CineD](http://www.cined.com/apple-iphone-18-pro-and-18-pro-max-announced-variable-aperture-main-camera-new-sensor-pro-controls-plus-the-foldable-iphone-duo)):
  - its ultra-wide is 48 MP rather than 12 MP;
  - its main camera has a variable aperture down to ƒ/4.0 that apps can control;
  - it records 4K at 120 fps and supports genlock (hardware frame sync) with third-party hardware.
- **The 14 Pro Max is weakest for moving data.** It has a Lightning port, and its ProRes video tops out at 4K30 (1080p30 on 128 GB models) ([14 Pro Max specs](https://support.apple.com/en-us/111846)).

What ARKit provides matters more than the sensors themselves. With scene depth enabled (`.sceneDepth`), each frame carries:

- a 256×192 depth map in metres;
- a three-level confidence map;
- a camera image of about 1920×1440 at 60 Hz, or 4K at about 30 Hz;
- the phone's full position and orientation (a 6-DoF pose).

([ARDepthData](https://developer.apple.com/documentation/arkit/ardepthdata); [Apple forum](https://developer.apple.com/forums/thread/709811))

**The LiDAR is rated to 5 m** ([Apple Newsroom](https://www.apple.com/newsroom/2020/03/apple-unveils-new-ipad-pro-with-lidar-scanner-and-trackpad-support-in-ipados/)). On an iPhone 12 Pro it measured objects larger than 10 cm to about ±1 cm, and a 130 m cliff to about ±10 cm ([GEUS](https://pub.geus.dk/en/publications/evaluation-of-the-apple-iphone-12-pro-lidar-for-an-application-in/)). On campus, that covers the ground, steps, benches and the wall next to you, and gives true metric scale for free. Upper floors and distant facades must still come from photos.

ARKit's poses are good but drift over time. One study found ARKit the most stable of four commercial tracking systems. A summary of its abstract puts the drift at about 0.02 m/s, a figure I could not confirm in the full paper ([Sensors, 2022](https://doaj.org/article/4845749bf71543bb9d8bd51082e46690)). At that rate, a ten-minute walk would drift about 12 m. One production splat pipeline still re-solves ARKit poses with COLMAP for this reason ([In The Pocket](https://www.inthepocket.com/blog/in-deep-gaussian-splat-pipeline)). The working pattern is short loops that end where they started, with ARKit poses as starting estimates that the desktop refines with bundle adjustment. ARKit's geo-tracking won't fix drift on the quads, because Apple's reference imagery "doesn't include images of gated or pedestrian-only areas" ([ARGeoTrackingConfiguration](https://developer.apple.com/documentation/arkit/argeotrackingconfiguration.md)).

**Adding this to Orb is a modest job, with one structural catch.** Orb already uses AVFoundation, Core Motion and Core Location, stores a JSON file per capture, and builds an unsigned IPA on a GitHub macOS runner for sideloading. That means the team can ship an ARKit mode without owning a Mac (`orb/README.md`). The catch: ARKit's tracking uses the ultra-wide camera internally, and starting an ARKit session stops any running AVFoundation camera session ([Apple forum 831657](https://developer.apple.com/forums/thread/831657); [Apple forum 812818](https://developer.apple.com/forums/thread/812818)). The walk mode therefore has to be a separate mode that records the 1× camera, not an add-on to the ultra-wide panorama capture.

What the walk mode needs to record is short:

- **Per frame:** the image, the 4×4 pose, the camera intrinsics, the tracking state, depth and confidence, and the exposure settings.
- **Per session:** GPS fixes, barometric altitude and raw motion-sensor data.
- **Export:** a COLMAP text model or a nerfstudio `transforms.json`.

Several existing apps show this works:

- **SplatKing's** LiDAR mode exports a COLMAP model built on the phone from ARKit poses, plus a fused LiDAR point cloud ([SplatKing guide](https://radiancefields.com/splatking/guide/pipelines)).
- **Stray Scanner and NeRFCapture** are MIT-licensed recorders; Stray Scanner lists GPS recording as an idea not yet built ([Stray Scanner](https://github.com/strayrobots/scanner); [NeRFCapture](https://github.com/jc211/NeRFCapture)).
- **nerfstudio** can import posed Polycam or Record3D captures without running COLMAP ([nerfstudio docs](https://docs.nerf.studio/quickstart/custom_dataset.html)).

The data volume is manageable. Uncompressed, depth plus confidence is 245,760 bytes per frame (256×192×4 bytes of depth plus 256×192 bytes of confidence). At 30 Hz that is about 0.44 GB per minute, or about 4.4 GB of raw depth for a ten-minute session before compression and video. The 15 and 18 Pro Max have room for that; the 14 Pro Max should offload over Wi-Fi rather than Lightning.

If the team would rather not write capture code, commercial apps cover part of the job. Their limits push toward many short captures:

- Polycam's $150-a-year Basic plan caps video at five minutes ([Polycam pricing](https://poly.cam/pricing)).
- Scaniverse warns that splat scans longer than 180 seconds "risk processing failure" ([Scaniverse 5.1](https://api-prod.scaniverse.com/news/v5-1)).
- KIRI Engine's raw LiDAR export needs its Pro tier ([KIRI v3.14](https://radiancefields.com/kiri-engine-releases-v3-14)).

**Three phones add throughput, not quality.** Only the 18 Pro Max supports genlock, so a hardware-synced three-phone rig is impossible with this set. Apple's Final Cut Camera can coordinate up to four iPhones, but it records ordinary video with no ARKit poses ([Apple Support](https://support.apple.com/guide/final-cut-camera/dev254ba2817/ios)). Sync doesn't matter for static buildings anyway, because structure-from-motion treats every frame as its own camera. The efficient plan is three people walking separate routes with the same app, overlapping at shared landmarks so their captures can be merged.

One purchase is worth considering: a consumer 360° camera. The Insta360 X5 ($549.99) shoots 8K 360° video and is now a common input for splats. It covers a whole quad in one pass, but has no LiDAR or ARKit poses ([Man of Many](https://manofmany.com/tech/insta360-x5-price-specs); [3DVF](https://3dvf.com/en/redaction/3d-gaussian-splatting-and-insta360-cameras-the-perfect-match/)). A Tampere University thesis that compared it with perspective cameras, including an iPhone 11, favoured the 360° camera for large scenes ([Trepo](https://trepo.tuni.fi/handle/10024/157725)).

Drones aren't worth the paperwork. UD requires written authorization for every flight, filed at least two weeks ahead, and bans flights over areas of public assembly ([UD UAS policy](https://sites.udel.edu/generalcounsel/policies/unmanned-aircraft-systems-uas/)). The roofs a drone would capture are already in the state lidar.

## Each 50-metre chunk costs GPU-hours, and a square kilometre holds hundreds

Once images and poses reach the desktop, the open-source tools are mature and run natively on Linux.

**COLMAP** (structure-from-motion) has been BSD-licensed since 4.2.0. Recent versions include GLOMAP as a "global mapper" and learned LoMa feature matching. They also add Caspar GPU bundle adjustment, "often one to two orders of magnitude faster" than COLMAP's previous GPU solver ([COLMAP 4.0](https://radiancefields.com/colmap-4.0-introduces-major-performance-and-infrastructure-updates); [COLMAP 4.1.0](https://radiancefields.com/colmap-4.1.0-ships-caspar-gpu-bundle-adjustment-and-native-360-reconstruction); [COLMAP 4.2.0](https://radiancefields.com/colmap-4.2.0-adds-multi-component-global-mapping-and-loma-learned-matching)). Its tutorial warns that matching every image against every other takes from minutes for tens of images to "days or weeks" for thousands. Large sets therefore need sequential, vocabulary-tree or GPS-restricted matching, and Orb's per-frame GPS supports the last option directly ([COLMAP tutorial](https://colmap.github.io/tutorial.html)).

**Splat trainers:**

- **gsplat** trains a standard scene of a few hundred images in 5.7 GB and 36 minutes on a TITAN RTX. Capped at 1 million Gaussians with its MCMC mode, it needs 1.98 GB and 15 minutes (on an A100) ([gsplat eval](https://docs.gsplat.studio/main/tests/eval.html)).
- **LichtFeld Studio** packages CUDA training with a Vulkan viewer and is in the AUR ([AUR](https://aur.archlinux.org/packages/lichtfeld-studio)).
- **Brush** trains through wgpu, with no CUDA dependency ([Brush](https://github.com/ArthurBrussee/brush)).

**For textured meshes**, RealityScan is free for students and mature on Windows. Its Linux build is an experimental Wine command-line release that needs an NVIDIA GPU with at least 8 GB of VRAM and targets Ubuntu 24.04 or Fedora ([RealityScan download](https://www.realityscan.com/en-US/download); [Epic docs](https://dev.epicgames.com/documentation/en-us/realityscan/realityscan-for-linux)).

Scale is where the plan breaks down. The best-documented walked campus capture is the "Campus" scene from Hierarchical 3D Gaussian Splatting (H3DGS, SIGGRAPH 2024). It used five GoPros on a helmet, each firing every half second. The scene was trained as 50×50 m chunks; for each chunk, the coarse, single-chunk and hierarchy stages took about an hour each on a 32 GB V100 ([H3DGS paper](https://arxiv.org/html/2406.12080)). Each chunk held 2–8 million Gaussians at about 400 bytes each, and the published scenes take 6 to 88 GB on disk.

| H3DGS scene     | Images | Path   | Area       | Chunks |
| --------------- | ------ | ------ | ---------- | ------ |
| SmallCity       | 5,822  | 450 m  | 40,000 m²  | 4      |
| Campus (walked) | 22,042 | 1.6 km | 55,000 m²  | 11     |
| BigCity         | 38,235 | 7 km   | 530,000 m² | 46     |

Scaling those numbers up is sobering. **The Campus scene works out to about 0.4 images per m² and one chunk per 5,000 m². At the same density, every square kilometre of UD would mean roughly 400,000 images, 200 chunks and about 600 V100-hours.** It would also produce tens to hundreds of gigabytes of splats, which would need streaming level-of-detail to reach a browser.

Newer methods ease the memory limit but not the capture work. "A LoD of Gaussians" trains more than 60 million Gaussians on a 24 GB card by streaming them from CPU RAM ([arXiv 2507.01110](https://arxiv.org/html/2507.01110v1)). ABCD keeps VRAM roughly constant whatever the scene size ([80.lv](https://80.lv/articles/how-abcd-trains-large-gaussian-splat-scenes-with-constant-vram)). Community captures of whole towns, at 33–90 million splats, already support walking and driving with collisions against "walls the scan found", but they publish no capture or compute details ([wascape](https://www.wascape.com/)). The phones' ultra-wides and LiDAR depth could reduce the image count, and newer GPUs would cut the hours. Still, no source documents a phone-captured campus. The realistic senior-design target is one to three hero areas of a few chunks each, not the whole campus.

Learned feed-forward models, which predict poses and depth directly from images, now handle large image sets. They are best used to seed the classical pipeline rather than replace it:

- **VGG-T³ (NVIDIA)** processes 1,000 images in 58 seconds, against VGGT's 11 minutes, though VGGT is slightly more accurate ([arXiv 2602.23361](https://arxiv.org/pdf/2602.23361)).
- **VGGT** itself ran out of memory beyond about 300 images in one comparison ([FastVGGT](https://arxiv.org/html/2509.02560v2)).
- **MapAnything (Meta)** handles up to 2,000 views, but only with 140 GB of memory. It accepts known poses, camera intrinsics and metric depth as optional inputs and exports a COLMAP model, which makes it a natural way to merge ARKit poses and LiDAR depth for one chunk ([map-anything](https://github.com/facebookresearch/map-anything)).

None of the sources showed these models beating bundle-adjusted structure-from-motion for metric accuracy at campus scale.

Splats look better than meshes, but they have no surfaces, so physics needs a separately generated collision mesh. PlayCanvas's `splat-transform` does this ([PlayCanvas blog](https://blog.playcanvas.com/turning-a-gaussian-splat-into-a-videogame/)):

- it voxelizes the splat at 5 cm;
- it flood-fills the walkable space from a seed point;
- it writes a smoothed collision mesh (GLB) that can feed a Recast navmesh, with a floor-fill option for outdoor scenes.

Research mesh extractors such as MILo produce cleaner surfaces, but they are benchmarked on objects and rooms, not campuses ([MILo](https://arxiv.org/html/2506.24096v2)). Every route shares the same weak spots: glass, shiny or texture-less walls, sky, foliage, moving people and cars, and thin railings ([COLMAP tutorial](https://colmap.github.io/tutorial.html); [H3DGS paper](https://arxiv.org/html/2406.12080)).

**The one unknown that decides how much of this the team can run itself is the desktop GPU's VRAM.** The laptop's M1 Pro under Asahi has no CUDA. That limits it to CPU-only COLMAP, plus possibly Brush built from source for Vulkan, which is untested.

| Tool                                     | VRAM needed                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| gsplat, one scene capped at 1M Gaussians | ~2 GB ([gsplat](https://docs.gsplat.studio/main/tests/eval.html))                                             |
| gsplat default / original 3DGS code      | 5.7 / 9.0 GB ([gsplat](https://docs.gsplat.studio/main/tests/eval.html))                                      |
| SPAG-4D with DAP or DA360                | 6 GB+ ([SPAG-4D](https://github.com/cedarconnor/SPAG4d))                                                      |
| CS2 Hammer (needs a ray-tracing GPU)     | RTX 2060-class, 6 GB ([Mapcore](https://www.mapcore.org/forums/thread/26872-counter-strike-2-workshop-q-a/))  |
| RealityScan Linux command-line build     | 8 GB minimum ([Epic](https://dev.epicgames.com/documentation/en-us/realityscan/realityscan-for-linux))        |
| Matrix-3D, low-VRAM modes                | 12–19 GB ([Matrix-3D](https://github.com/SkyworkAI/Matrix-3D))                                                |
| H3DGS viewer, default budget             | 16 GB ([H3DGS code](https://github.com/graphdeco-inria/hierarchical-3d-gaussians))                            |
| HunyuanWorld 1.0                         | ~24 GB in FP8, ~40 GB at full precision ([ComfyUI wrapper](https://github.com/krmahil/comfyui-hunyuan-world)) |

## Bunny hopping needs lidar blockouts, not scanned floors

### Delaware's 2023 lidar and OSM already outline every building

The state has already flown the campus. **The USGS 3DEP collection DE_Statewide_B23 was flown between March and May 2023, before leaf-out, at Quality Level 1. It was published in May 2025, and its tested vertical error (RMSE) is 4.21 cm** ([USGS 3DEP index](https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer/24/query?geometry=-75.752,39.678&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json); [USGS project report](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/metadata/DE_Statewide_B23/USGS_DE_Statewide_B23_Project_Report.pdf)). It is available three ways:

- nine LAZ tiles covering campus, each about 0.5 GB ([TNM Access API](https://tnmaccess.nationalmap.gov/api/v1/products?bbox=-75.765,39.665,-75.740,39.690&datasets=Lidar%20Point%20Cloud%20%28LPC%29&max=100&outputFormat=JSON));
- a statewide cloud of 211 billion points on AWS, which PDAL can crop to just the campus ([USGS EPT](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/DE_Statewide_1_B23/ept.json); [PDAL readers.ept](https://pdal.io/en/stable/stages/readers.ept.html));
- a 0.5 m bare-earth elevation model.

The only catch is that buildings are not classified: the delivered classes are ground, water, bridge deck, noise and "unclassified". The state's terms ask only that products derived from the data acknowledge the USGS ([FirstMap item info](https://imagery.firstmap.delaware.gov/imagery/rest/services/Elevation/DE_Lidar_DEM_2023/ImageServer/info/iteminfo?f=pjson)).

OpenStreetMap supplies the building outlines that separate roofs from trees. A live pull found 211 buildings inside UD's campus polygons, 173 of them named. Height data is nearly absent: **25 have a floor count and none has a `height` tag** ([OSM API](https://api.openstreetmap.org/api/0.6/map?bbox=-75.7650,39.6640,-75.7380,39.6900)). Overture's October 2026 release adds Microsoft's machine-learned heights to most outlines in the area, but they are coarse. One record named "Christiana East Tower" lists 14.3 m, far too low for a residence tower, so these heights are a fallback at best ([Overture release](https://overturemaps-us-west-2.s3.amazonaws.com/?prefix=release/&delimiter=/); [Overture buildings guide](https://docs.overturemaps.org/guides/buildings)). For ground textures, Delaware FirstMap's 2024 aerial imagery has 0.152 m pixels, is statewide and was taken before leaf-out ([FirstMap 2024 imagery](https://imagery.firstmap.delaware.gov/imagery/rest/services/DE_Imagery/DE_Imagery_2024/ImageServer/info/iteminfo?f=pjson)).

These pieces combine into a scriptable pipeline:

1. Subtract the ground model from a first-return surface model to get each point's height above ground.
2. Give each OSM outline a height (for example, the 90th percentile of the points inside it) and a roof type from fitting planes to its roof points.
3. Extrude the buildings in Blender.
4. Drape the 2024 imagery over the terrain.
5. Reproject everything to UTM 18N so that one unit equals one metre.

This is the Build the Earth approach: OSM plus public elevation data, generated automatically, with people adding detail ([Build the Earth](https://en.wikipedia.org/wiki/Build_the_Earth)). Credit OSM, under its ODbL licence, in the game.

The tempting shortcut is illegal. **Google's Photorealistic 3D Tiles may be streamed for live display only.** Google's policy forbids caching or storing them, and forbids creating 3D objects "extracted, traced, or otherwise derived by hand or machine" from them. The Maps Platform terms separately forbid tracing building outlines and building terrain models from Google content ([Map Tiles policies](https://developers.google.com/maps/documentation/tile/policies); [Google Maps Platform Terms](https://cloud.google.com/maps-platform/terms)). Beyond 1,000 free root-tile requests a month, they cost $6 per 1,000 ([GMP pricing](https://developers.google.com/maps/billing-and-pricing/pricing)).

The lidar is therefore the only licence-clean source of whole-campus geometry, and it also covers the roofs that ground capture can't see. The phones' job becomes detail where players actually go: the Green, the Main Street frontage, the Memorial Hall steps.

### Source movement re-reads the floor every tick

CS:GO movement is a small set of rules, documented in Valve's published Source SDK 2013 code and Adrian Biagioli's standard explainer ([gamemovement.cpp](https://github.com/ValveSoftware/source-sdk-2013/blob/master/src/game/shared/gamemovement.cpp); [Biagioli](https://adrianb.io/2015/02/14/bunnyhop.html)):

- **Acceleration** only adds velocity along the direction the player is pressing, until the speed in that direction reaches the target speed.
- **In the air**, the same rule applies with the target speed capped at 30 units/s. Because only the speed along the pressed direction is capped, turning while strafing raises total speed. That is air strafing.
- **Ground friction** uses a minimum "stopspeed".
- **The jump check runs before friction.** A jump on the tick of landing therefore skips friction entirely, and that is the bunny hop.
- **Collision** sweeps a box-shaped hull through the world. On contact, it removes the velocity component into the surface ("clips" it), handling up to four bounces against up to five planes per tick.
- **Ground** is any surface whose normal has a vertical component (z) of at least 0.7, which is a slope of about 45.6° or less.

CS2's datamined defaults keep CS:GO's acceleration values ([CS2 convars](https://github.com/SteamTracking/GameTracking-CS2/blob/master/DumpSource2/convars.txt)). A January 2026 update, reported by third-party mirrors of the patch notes, changed jumping:

- landing is now timed in sub-tick precision;
- the bunny-hop window is 1/128 s, with a 1/64 s penalty for spamming jump;
- stamina now applies only under `sv_legacy_jump`.

([Esports News UK](https://esports-news.co.uk/2026/01/22/counter-strike-january-21-update-anubis-changes/); [CSGODOT PR #66](https://github.com/sidcarrollworks/CSGODOT/pull/66))

For a campus game, the pragmatic target is the CS:GO-style model: a fixed 64 or 128 Hz tick with optional auto-bhop.

| CS2 setting                          | Default                                     | In metres (1 unit ≈ 1 inch) |
| ------------------------------------ | ------------------------------------------- | --------------------------- |
| sv_accelerate / sv_airaccelerate     | 5.5 / 12                                    | —                           |
| sv_air_max_wishspeed (air speed cap) | 30 u/s                                      | 0.76 m/s                    |
| sv_friction / sv_stopspeed           | 5.2 / 80 u/s                                | — / 2.03 m/s                |
| sv_gravity                           | 800 u/s²                                    | 20.3 m/s²                   |
| sv_jump_impulse                      | 301.99 u/s (= √(2·800·57), a ~57-unit jump) | jump peak ~1.45 m           |
| Knife run speed                      | 250 u/s                                     | 6.35 m/s                    |
| sv_standable_normal / sv_stepsize    | 0.7 / 18 u                                  | ~45.6° slope / 0.46 m step  |
| Player hull height (Source 1)        | 72 u                                        | 1.83 m                      |

The units come from the Valve Developer Community wiki ([Hammer Units](https://developer.valvesoftware.com/wiki/Hammer_Units); [Dimensions](https://developer.valvesoftware.com/wiki/Dimensions_%28Half-Life_2_and_Counter-Strike%3A_Source%29)). The conversion is a design decision. **On a true 1:1 campus, a CS2 jump clears about 1.45 m, so benches, planters and knee walls all become platforms. At knife speed, a full kilometre of campus takes about 2.6 minutes to cross.** That speed makes a whole-campus blockout playable rather than tedious.

Write the movement code from these descriptions rather than copying source code. The Source SDK licence permits use only "to develop a modified Valve game running on Valve's Source 1 engine" ([SDK licence](https://github.com/ValveSoftware/source-sdk-2013/blob/master/LICENSE)), and Quake III's movement code is GPL-2.0, which would force the derived web client to be GPL as well ([bg_pmove.c](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/bg_pmove.c)). Young TypeScript libraries exist to borrow from:

- **`unsurf/cs-movement`** (Apache-2.0) is a headless library with bunny hopping, surfing and air strafing. It collides only against plane-based boxes, not triangle meshes, and has six stars ([cs-movement](https://github.com/unsurf/cs-movement)).
- **BhopCraft** (MIT) reimplements Valve's movement algorithms in three.js ([BhopCraft](https://github.com/BurnyCoder/minecraft-with-bunnyhopping)).

Two other tools are less suitable:

- **Rapier's character controller** is the wrong fit. It only translates a shape and slides it along surfaces, it doesn't apply gravity, and its snap-to-ground option would glue players to ramps ([Rapier docs](https://rapier.rs/docs/user_guides/javascript/character_controller)).
- **three-mesh-bvh** (MIT) can sweep shapes against a mesh if collision ever has to be a mesh ([three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)).

My estimate is that the movement module itself is a few hundred lines.

The algorithm also explains why scans make bad floors. A scanned floor is millions of slightly tilted triangles. Every landing clips velocity against a different normal, which leaks horizontal speed. Any tiny facet steeper than 45.6° counts as a wall and triggers random slides. Holes let the hull fall through. Game-asset guidance warns against using a full scan for collision in any case ([KIRI Engine blog](https://www.kiriengine.app/blog/photo-scan-game-asset-workflow)), and Marble's own collision mesh is described as "blobby" with holes in hard-to-reconstruct regions ([Marble mesh export](https://docs.worldlabs.ai/marble/export/mesh)).

The collision layer should instead be:

- a smoothed ground surface from the lidar;
- OSM outlines extruded into prisms, whose flat faces are ideal for the clipping step;
- hand-placed boxes for steps, benches, walls and tree trunks;
- invisible boundary walls.

Keep it to a few thousand planes. Splats or meshes are then aligned on top as visuals only. For hero areas, `splat-transform`'s voxel collision mesh is the fastest automatic starting point, but its floors should still be replaced with flat ground.

## The browser build fits UDelaWhere; CS2 is a side door

The web route builds on what the app already has:

- **three.js:** UDelaWhere already ships three 0.185.1 as a dependency of photo-sphere-viewer. Its `^0.185.1` range locks it to 0.185.x (`node_modules/@photo-sphere-viewer/core/package.json`).
- **three r186** (24 September 2026) added a native Gaussian splat renderer for WebGL and WebGPU, plus loading of the newly ratified glTF standard for splats, `KHR_gaussian_splatting` ([three.js r186](https://github.com/mrdoob/three.js/releases/tag/r186); [Khronos spec](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_gaussian_splatting/README.md)). Adopting it means either shipping a second copy of three on the 3D page or waiting for photo-sphere-viewer to update.
- **Spark 2.4** (MIT) is the alternative within the three.js ecosystem. It streams level-of-detail splat files over HTTP range requests and renders 2.5 million splats per frame by default on desktop and 1.5 million on iOS ([Spark](https://github.com/sparkjsdev/spark); [Spark LoD](https://sparkjs.dev/docs/lod-getting-started/)).
- **PlayCanvas** (MIT) has the best published performance. Its WebGPU renderer draws 10 million splats at 124 fps on an M4 Max, against 48 fps in WebGL 2, and 1 million at 78 fps on an iPhone 13 Pro Max ([PlayCanvas blog](https://blog.playcanvas.com/new-in-supersplat-webgpu-and-streaming-bring-huge-performance-wins/)). It also has a complete pipeline from splat to collision mesh to navmesh. The cost is learning a second scene graph.

Two caveats apply to all of these. Splats don't write depth, so players and gameplay objects must be drawn as opaque meshes ([Spark renderer docs](https://github.com/sparkjsdev/spark/blob/main/docs/docs/spark-renderer.md)). And because WebGPU support on Asahi Linux is uncertain, a WebGL 2 path should exist.

For multiplayer, Colyseus 0.18 (MIT) provides client-side prediction and server reconciliation around a deterministic step function you write. The same headless TypeScript movement step can therefore run on the server and in the browser, as long as both use the same proxy collision geometry ([Colyseus docs](https://docs.colyseus.io/netcode/client-prediction)).

The CS2 Workshop route trades the web app for authentic movement:

- **Free:** Valve's netcode and sub-tick input. The desktop's existing Docker CS2 server can load a Workshop map by its ID ([Workshop FAQ](https://www.counter-strike.net/workshop/workshopfaq); [DatHost](https://help.dathost.net/article/144-cs2-workshop-maps)).
- **Tools:** Hammer is Windows-only. On Arch it runs under Proton only with workarounds, and a user who got it running called it "a bit buggy at times" ([Steam thread](https://steamcommunity.com/app/730/discussions/0/3881596897258414799/)). It needs a ray-tracing GPU ([Mapcore](https://www.mapcore.org/forums/thread/26872-counter-strike-2-workshop-q-a/)).
- **Map size:** Source 1 maps were limited to ±16,384 units, about 832 m across ([VERC FAQ](https://twhl.info/wiki/page/VERC:_Half-Life_2_and_Source_Mod_FAQ)). No CS2 limit has been confirmed, so a 1:1 map would probably cover a district rather than the whole campus.
- **Looks:** CS2 has no splat renderer, so only decimated meshes would carry the photogrammetry.
- **Reach:** players need CS2 installed, and the map can't appear inside UDelaWhere.

Several rules apply to anything published:

- **UD marks.** UD requires written approval from its Office of Communications and Marketing for any use of its trademarks, logos or images. Contact trademark-licensing@udel.edu before a public release ([UD Licensing and Trademarks](https://www.udel.edu/home/ocm/brand/licensing-trademark/)).
- **Building exteriors.** U.S. copyright law permits pictures of buildings visible from public places ([17 U.S.C. §120](https://law.justia.com/codes/us/title-17/chapter-1/sec-120/)). No case has decided whether a navigable 3D model counts as a picture.
- **People.** Faces should be blurred before any upload; Marble's Terms of Service also prohibit violating "rights of publicity or privacy".
- **Model and data licences.** SHARP's research-only licence, Tencent's territory exclusions and Google's terms each rule out one shortcut. MIT/BSD/Apache tools and public data rule out none.

| Piece                                            | Plausible for this team?                | What limits it                                                              |
| ------------------------------------------------ | --------------------------------------- | --------------------------------------------------------------------------- |
| 3D from the existing Orb library                 | Bubbles only                            | No parallax; stations too far apart                                         |
| Marble or DAP bubble prototype from one panorama | Yes, in days                            | Movable area of a few metres; collision quality; paid plan or licence terms |
| Orb walk mode (ARKit + LiDAR + GPS export)       | Yes                                     | Testing on the phones; ARKit drift; storage on the 14 Pro Max               |
| Photoreal splats of 1–3 hero areas               | Yes, if the desktop has ~8 GB+ VRAM     | Capture discipline; people, cars, glass                                     |
| Photoreal whole campus from phones               | No, not within a senior-design schedule | ~400k images and ~600 GPU-hours per km² at H3DGS density                    |
| Whole-campus blockout from lidar and OSM         | Yes                                     | Scripting; landmark detail by hand                                          |
| CS:GO movement in the browser                    | Yes                                     | Writing it from the descriptions; tuning                                    |
| Bunny hopping on raw scans                       | No                                      | Noisy normals and holes                                                     |
| CS2 Workshop version                             | Partly                                  | Windows tools, map size, no splats, outside the web app                     |

## Conclusion

The question "how do we turn our photos into 3D" turns out to be backwards. Delaware has already measured the campus's shape to a few centimetres, for free. The photos' job is appearance, and the phones' job is to measure only what lidar can't see: ground-level detail where players actually move. This changes Orb's role rather than replacing it. Its zero-parallax panoramas stay ideal for GeoGuessr rounds and skyboxes. A walk mode turns the same app, with its GPS and library code, into a survey tool. And Orb's GPS fixes are what tie splats, panoramas and lidar into one coordinate frame. The tension between photoreal splats and CS movement is also real, not a compromise to apologize for. Bunny hopping rewards clean flat surfaces, and a fast, low camera exposes splat floaters. A lidar shell with splat hero areas is therefore the right design, not a fallback.

The first milestone should test how the game feels, not how real it looks. Two prototypes answer the riskiest questions in days rather than weeks:

- **A lidar-and-OSM blockout of one quad with the movement loop** shows whether hopping across a real campus at 1:1 scale is fun.
- **A Marble world built from one Orb panorama** shows what photoreal looks like in the existing three.js stack.

Four facts should be checked before committing hardware time:

- the desktop's VRAM (`nvidia-smi`);
- whether WebGPU works under Asahi;
- the point density of one lidar tile (`pdal info --stats`);
- whether ARKit geo-tracking reports coverage at the campus coordinates.

Building on MIT-, BSD- and Apache-licensed tools and public data also protects the project from the vendor and licence churn that already affects this field. World Labs is being acquired, Tencent's licences fence off whole regions, and Google's terms forbid the most obvious shortcut.
