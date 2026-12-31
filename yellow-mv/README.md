# 2026 — YELLOW

An analog, grunge-leaning music video. *Memories don't stay inside their frames.*
39.7 s · 1440×1080 (4:3) · 30 fps · Rec.709.

Photos, videos, the song and all renders are **not** in git (see `.gitignore`).

## Music map
Song section 97.0 → 136.7 s. About 79 BPM: beat 0.759 s, bar 3.035 s. Times below are video time.

| Time | Music | Picture |
|---|---|---|
| 0.0 | fade in, first chord at 0.55 | Black, then a glowing round window with her silhouette |
| 1.9–6.3 | thins out to near silence | The window melts into the sea; two silhouettes walk to each other and embrace |
| 6.4 | gap | Eight black frames |
| 6.6 | **the band slams in** | Negative flash; two bodies, each filled with a memory, then each other |
| 9.7 | bar 2 | Torn paper and halftone portraits; the kiss lands on the third beat |
| 12.7 | bar 3 | Night crossing with smeared light; her eyes torn across the beach |
| 15.7 | bar 4 | Contact sheet that keeps moving; one frame gets circled and we push in |
| 18.8 | bar 5 | That photo turns into the video shot moments later; the world behind changes |
| 21.8 | bar 6 | Holding hands in front of a yellow sun |
| 24.8 | bar 7, peak | Dancing inside a projected flower that outgrows its screen |
| 27.9 | bar 8, peak | The embrace, filled with photographs, slowing down |
| 30.9 | music falls away | Quiet sea; a print develops above them |
| 33.9 | held chords | The print has become the whole frame, and colour returns |
| 38.1–39.7 | fade out | The same photograph, uninterrupted |

## Look
Each clip is balanced on its own first (`G` in `render.py`), then goes through `grunge()` in `lib.py`: cold,
bleached contrast in which yellow is the only strong colour and skin keeps its own. `finish()` adds weave,
halation, dirt and grain. The last photograph leaves that look and returns to warm, full colour.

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
python prep.py                                    # decode clips, make mattes
python cutouts.py                                 # still cut-outs
python render.py stills /tmp/look 225 700 1150    # quick look at single frames
OMP_NUM_THREADS=1 python render.py full /tmp/chunks
python finish.py /tmp/chunks                      # final + preview
python export_assets.py                           # mattes, composites, grades
python describe.py                                # inventory tables (kept out of git: it describes private clips)
```

After changing a scene, delete the chunks it touches (24 frames each) before running `full` again.
