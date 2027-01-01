# 2026 — YELLOW

A music video made from one couple's own photos and clips. Full colour, nothing drawn on top.
39.7 s · 1440×1080 (4:3) · 30 fps · Rec.709.

Photos, videos, the song and all renders are **not** in git (see `.gitignore`).

## Current cuts: two versions of the same edit
Both are the second cut (`render_v2.py`) with its paper grounds, cut-outs, circles, borders, timing and colours, minus every drawn line. Four photos of both people replace the solo cut-outs at 6.6–8.2 s.

| File | What it is |
|---|---|
| `render_v8.py` | Plain, no effect |
| `step.py` | The same cut with step printing |

**Since those two renders** (`render_v8.py` only, step printing is no longer used):
- The last shot is now two people hugging in silhouette. The wall of photos draws them, then fades until only the silhouette is left. Rendered and checked as a clip of its own.
- The tinted dancers at 23.3 s are replaced in the code by three photos of both people, and the shot before them is slid to fill the frame. Not rendered into a full video yet.

**Step printing:** about five pictures a second, on quarter beats of the song (79.076 BPM), each one a long exposure that is then printed several times. Clips are smeared along their own movement (optical flow) with the sharpest instant on top. Photos get a hand-held sway with a flash at the end. Photo bursts are exposed on top of each other. Nothing is smeared across a cut.

```sh
cd production/src; export OMP_NUM_THREADS=1      # after the steps of the second cut (prep.py, bursts.py, cutouts.py, wall.py)
python cutouts_duo.py                            # the four new cut-outs
python render_v8.py full /tmp/plain && python finish.py /tmp/plain 2026_YELLOW_v8_no_effect
python step.py full /tmp/step && python finish.py /tmp/step 2026_YELLOW_v8_step_printing
```

---

# Previous cut: full frame, no paper (`render_v7.py`)
Same order, timing, colours and song section (97.0 → 136.7 s) as `render_v2.py`. Removed: every drawn line, paper ground, cut-out, ragged border and film scratch.

| Time | Picture |
|---|---|
| 0–6.4 | Two people walk to each other by the sea, then black |
| 6.6–9.7 | The band comes in: four photos of both, then a kiss |
| 9.7–12.7 | Nights out |
| 12.7–15.7 | Mirrors, each one filling the frame |
| 15.7–18.8 | Mirror selfies and a red gate, flipped like stop motion |
| 18.8–24.8 | The sea, rooms made of light, the aquarium |
| 24.8–27.9 | Hands held in front of a yellow sun, then a dance |
| 27.9–30.7 | Photos of both, faster and faster, then black |
| 30.9–39.7 | One evening pulls back into a wall of photos that draws the two of them. The sun lights up on the last chord and fades |

It imports the scenes of `render_v2.py`, switches the marker off and replaces the scenes that were built on drawings or paper. The sun is the real light in the clip with its colour turned from red to yellow.

```sh
cd production/src; export OMP_NUM_THREADS=1      # after the steps of the second cut (prep.py, bursts.py, wall.py)
python render_v7.py full /tmp/v7
python finish.py /tmp/v7 2026_YELLOW_v7
```

---

# Previous cut: together (`duo.py`)
24.3 s, 188 photos, none used twice, both people in every one.

Song section 229.31 → 253.57 s, the loudest part and the end of it. Pictures change on the drum hits, about 9 a second until the band stops.

| Time | Picture |
|---|---|
| 0–7.0 | Side by side, starting on a kiss, then black |
| 7.2–10.3 | Small in big places: a red gate, the sea, mirrors, neon |
| 10.3–13.3 | Side by side with the places swapped |
| 13.3–16.2 | Close, then black |
| 16.3–20.0 | Everything at once, the fastest run |
| 20.0–24.3 | The band stops, the flipping runs down like a wheel and stops on a kiss |

`duo.py` holds the photo lists and the order. It uses the framing, light, grade and export of `full.py` below.
Framings: `2` side by side, `X` close, `W` wide. Rebuild from `production/src` after the steps of the previous cut:

```sh
export FAST_TMP=/tmp/duo OMP_NUM_THREADS=1; mkdir -p $FAST_TMP
python pairs.py                                  # finds the photos that have both people in them
SIZE=small python duo.py sheet /tmp/duo/sheet.jpg
python duo.py chunks /tmp/duo/chunks
python duo.py join /tmp/duo/chunks 2026_YELLOW_v6
```

---

# Previous cut: the flipbook with solo photos (`full.py`)
39.4 s, 302 photos.

Song section 214.13 → 253.57 s, the loudest part. The band stops at about 36 s in video time. Pictures change on the drum hits, about 8 a second.

| Time | Picture |
|---|---|
| 0–5.7 | One person, always on the right |
| 5.7–8.0 | The other, always on the left |
| 8.0–13.1 | The two flip back and forth, faster and faster, then black |
| 13.3–22.4 | Together in one photo |
| 22.4–25.3 | Close-ups, then black |
| 25.4–31.5 | Together again, places swapped |
| 31.5–35.1 | Fastest run, moving through the colours from red to blue to pink |
| 35.1–39.4 | The flipping runs down like a wheel, and stops on a kiss |

- **Lock:** each photo is only moved, scaled and levelled so the eyes land on fixed points. Faces are never warped.
- **Light:** exposure is set for the faces first. Neighbouring photos are matched in brightness so the speed does not strobe.
- **Grade:** `flip_grade.py`. Each photo is balanced on its own, then gets one rich film curve with grain.
- **Glitches:** three very short ones, made by damaging the JPEG data (`fast.bend`).
- **Export:** final H.264 High CRF 18, max 34 Mb/s, AAC 320 kb/s; preview 960×720. Song level −3.2 dB (peak −2.2 dBFS), fade out 1.7 s.

Rebuild from `production/src` (after the album download and inventory steps below):

```sh
export FAST_TMP=/tmp/flip OMP_NUM_THREADS=1; mkdir -p $FAST_TMP
python flip_prep.py faces && python flip_prep.py hits     # yunet.onnx and sface.onnx from the OpenCV Zoo in production/models
SIZE=small python full.py sheet /tmp/flip/sheet.jpg       # every picture in order; also measures brightness
python full.py chunks /tmp/flip/chunks                    # delete a chunk (8 pictures each) to redo it
python full.py join /tmp/flip/chunks 2026_YELLOW_v5
```

To replace one picture, add it to `SWAP` in `full.py`.

---

# Earlier cut: masks and double exposures (`render_v4.py`)
39.7 s, cold and grungy.

## Music map
Song section 97.0 → 136.7 s. About 79 BPM: beat 0.759 s, bar 3.035 s. Times below are video time.

| Time | Music | Picture |
|---|---|---|
| 0–6.6 | first chord, then near silence | A small yellow sun glows inside dark hair. Two giants stand in the clouds. The camera moves into windblown hair until it is the only black left |
| 6.6 | **the band comes in** | One glitch, then night streets; a figure in the crowd is filled with the sea |
| 12.7 | builds | Wind and sea; flowers fill a head of hair, then the whole frame |
| 18.8 | builds | An aquarium shows a photograph; a window opens on a portrait; a round window opens into a tunnel |
| 24.8 | peak | Two silhouettes in front of a yellow sun, which grows until its light is the room they dance in |
| 27.9 | peak | Twelve photographs, faster and faster; glitch; black |
| 30.9–39.7 | music falls away | Quiet by the sea. The giants return, facing each other. The sea goes dark and the embrace stays lit in gold |

This cut keeps the footage, grade and frame loop of the third (`render_v3.py`) and adds
masks and overlays. The older cuts (`render.py`, `render_v2.py`) are kept for reference.

## Look
Each clip is balanced on its own, then goes through `cold()` in `grade_v3.py`: a blue-grey print curve with soft blacks,
skin that keeps a little warmth, and real yellow left in. No drawings, paper or text.

Every mask comes from the footage. Dark shapes (hair, a coat, silhouettes) hold another place as a double exposure;
bright shapes (a window, a tank, the sun) open onto one. Body mattes are made by `prep.py`; faces are never cut by an edge.
Glitches sit only on the biggest hits (the `GL` table).

## Export settings
| | Final | Preview |
|---|---|---|
| Size | 1440×1080 | 960×720 |
| Video | H.264 High, CRF 18, max 26 Mb/s, grain tune, yuv420p | H.264 High, CRF 21, max 7 Mb/s |
| Audio | AAC 320 kb/s, 44.1 kHz | AAC 192 kb/s |

Song level −1.2 dB (peak −0.5 dBFS). Fades 0.35 s in, 1.6 s out.

## Rebuild
Needs Python 3 with numpy, opencv-python-headless, scipy, librosa, soundfile, numba, onnxruntime, plus ffmpeg.
Put the song at `assets/audio/Wisp - Yellow.mp3` and the two models (`rvm_resnet50_fp32.onnx`, `isnet.onnx`) in `production/models/`.
Run from `production/src`:

```sh
python download_album.py <album-token> ../..      # originals -> assets/original
python inventory.py ../.. probe && python inventory.py ../.. sheets
python analyze_music.py "../../assets/audio/Wisp - Yellow.mp3" ../../analysis/music_analysis
python prep.py                                    # decode clips and make body mattes
python meet_matte.py                              # matte for the closing embrace
python render_v4.py stills /tmp/look 58 600 1165  # quick look at single frames
OMP_NUM_THREADS=1 python render_v4.py full /tmp/chunks
python finish.py /tmp/chunks 2026_YELLOW_v4       # final + preview
python describe.py                                # inventory tables (kept out of git: it describes private clips)
```

After changing a scene, delete the chunks it touches (24 frames each) before running `full` again.

## Style tests (fast cut)
Three 8.4 s tests on the loudest part of the song. The flipbook (`test_c.py`, in colour `test_c2.py`) became the current cut.
`production/src/fast.py` is the engine; `test_a.py` (burst), `test_b.py` (tape) and `test_c.py` (flipbook) are the shot lists and grades.

    python production/src/fast.py test_a sheet out.jpg     # one cell per shot
    python production/src/fast.py test_a render out.mp4    # 960x720 with sound

`test_c` needs `test_c.measure()` run once first (it orders the photos by brightness). Face alignment uses `production/models/yunet.onnx` (OpenCV Zoo).
