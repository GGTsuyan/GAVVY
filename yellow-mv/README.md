# 2026 — YELLOW

A cold, grungy, simple analog music video. *Memories don't stay inside their frames.*
39.7 s · 1440×1080 (4:3) · 30 fps · Rec.709.

Photos, videos, the song and all renders are **not** in git (see `.gitignore`).

## Music map
Song section 97.0 → 136.7 s. About 79 BPM: beat 0.759 s, bar 3.035 s. Times below are video time.

| Time | Music | Picture |
|---|---|---|
| 0–6.6 | first chord, then near silence | Black. Hair against a grey sea, dark clouds, a hand in the wind, with black between them |
| 6.6 | **the band comes in** | One glitch, then night streets: headlights, rain, traffic, a yellow sign |
| 12.7 | builds | Wind and sea: hair, held hands, a silhouette in the surf |
| 18.8 | builds | Behind glass: dark shapes in front of the aquarium; one negative flash |
| 24.8 | peak | Holding hands in front of a yellow sun, then dancing in projected light |
| 27.9 | peak | Twelve photographs of two people, faster and faster; glitch; black |
| 30.9–39.7 | music falls away | Three quiet shots by the sea with black between them, fading on the embrace |

This is the third cut (`render_v3.py`): one full-frame shot at a time, hard cuts, black pauses.
No drawings, paper, masks or text. The first two cuts (`render.py`, `render_v2.py`) are kept for reference.

## Look
Each clip is balanced on its own, then goes through `cold()` in `grade_v3.py`: a blue-grey print curve with soft blacks,
skin that keeps a little warmth, and real yellow left in. `haze()` spills backlight round people, `drag()` is a slow
shutter, and `glitch()` slides strips of the previous shot for 3–5 frames. Glitches sit only on the biggest hits
(the `GL` table), and the one negative is in `NEG`.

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
python prep.py                                    # decode clips (mattes only for the older cuts)
python render_v3.py stills /tmp/look 40 212 760   # quick look at single frames
OMP_NUM_THREADS=1 python render_v3.py full /tmp/chunks
python finish.py /tmp/chunks 2026_YELLOW_v3       # final + preview
python describe.py                                # inventory tables (kept out of git: it describes private clips)
```

After changing a scene, delete the chunks it touches (24 frames each) before running `full` again.
