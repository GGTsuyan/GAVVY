# 2026 — YELLOW

A cold, grungy analog music video built from masks and double exposures. *Memories don't stay inside their frames.*
39.7 s · 1440×1080 (4:3) · 30 fps · Rec.709.

Photos, videos, the song and all renders are **not** in git (see `.gitignore`).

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

This is the fourth cut (`render_v4.py`). It keeps the footage, grade and frame loop of the third (`render_v3.py`) and adds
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
Three 8.4 s tests on the loudest part of the song, for choosing the direction of the next full cut.
`production/src/fast.py` is the engine; `test_a.py` (burst), `test_b.py` (tape) and `test_c.py` (flipbook) are the shot lists and grades.

    python production/src/fast.py test_a sheet out.jpg     # one cell per shot
    python production/src/fast.py test_a render out.mp4    # 960x720 with sound

`test_c` needs `test_c.measure()` run once first (it orders the photos by brightness). Face alignment uses `production/models/yunet.onnx` (OpenCV Zoo).
