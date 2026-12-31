# 2026 — YELLOW

A hand-drawn, grunge-leaning analog music video. *Memories don't stay inside their frames.*
39.7 s · 1440×1080 (4:3) · 30 fps · Rec.709.

Photos, videos, the song and all renders are **not** in git (see `.gitignore`).

## Music map
Song section 97.0 → 136.7 s. About 79 BPM: beat 0.759 s, bar 3.035 s. Times below are video time.

| Time | Music | Picture |
|---|---|---|
| 0.5 | first chord | On black, a yellow marker draws one star |
| 1–6.3 | thins out to near silence | Blue-hour beach; stars fill the sky as two silhouettes walk to each other |
| 6.6 | **the band slams in** | Cut-outs pasted on yellow, cream and red paper; a mirror photo burst ends in a kiss |
| 9.7 | bar 2 | Nights out under neon, outlined by the marker |
| 12.7 | bar 3 | Round mirrors and windows, all the same circle, until the marker colours it in |
| 15.7 | bar 4 | Photo bursts played back as stop-motion |
| 18.8 | bar 5 | The sea: hands, wind, a drawn sun |
| 21.8 | bar 6 | Rooms made of projected light; the aquarium |
| 24.8 | bar 7, peak | Holding hands inside the yellow sun, then dancing inside a drawn flower |
| 27.9 | bar 8, peak | Sixteen photographs, faster and faster |
| 30.9 | music falls away | One evening by the sea pulls back into a wall of 1,296 prints |
| 37.0 | last chord | The prints add up to two people hand in hand in front of the sun; rays and stars are drawn |

This is the second cut (`render_v2.py`). The first cut (`render.py`) is kept for reference.

## Look
Each clip is balanced on its own, then goes through `film()` in `draw.py`: deep blacks, cool shadows, warm skin,
and a yellow slightly louder than life. The grunge lives in the paper, torn film gates, rough cut-outs and dry marker
strokes rather than on faces. `draw.py` holds the marker (strokes that redraw every three frames), `bursts.py`
lines up photo bursts, and `wall.py` builds the closing photomosaic.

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
python bursts.py                                  # line up the photo bursts
python wall.py                                    # lay out the closing wall
python render_v2.py stills /tmp/look 205 760 1150 # quick look at single frames
OMP_NUM_THREADS=1 python render_v2.py full /tmp/chunks
python finish.py /tmp/chunks 2026_YELLOW_v2       # final + preview
python export_assets.py                           # mattes, composites, grades
python describe.py                                # inventory tables (kept out of git: it describes private clips)
```

After changing a scene, delete the chunks it touches (24 frames each) before running `full` again.
