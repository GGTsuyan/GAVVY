# Gabriel Suyan, portfolio

A static site: React and Vite, prerendered to plain HTML. It lives in its own folder and shares nothing with the app around it.

```bash
cd portfolio
npm install
npm run dev      # work on it
npm test         # checks that every slug, picture and video link is right
npm run build    # writes dist/
```

## The pages

| Address | What it is |
| --- | --- |
| `/` | The choice: one sentence cut in two, each half a way in |
| `/dev` | Development portfolio. Send this one to employers. |
| `/film` | Creative portfolio. Send this one to clients. |

Each has its own title, description and link preview picture (`public/og.jpg`, `og-dev.jpg`, `og-film.jpg`).
Jobs, education and experiments can be kept to one side; the notes in each file say how.

## Changing the content

Everything is in `src/data`. No design changes needed.

| To change | Edit |
| --- | --- |
| Name, availability, email, social links | `site.js` |
| The two portfolios: their intros, titles, and what plays in the frame | `sides` in `site.js` |
| Development projects | `development.js` |
| Videos | `film.js` |
| Smaller pieces | `experiments.js` |
| About, and your photo | `about.js` |
| Jobs, education, tools, certificates | `experience.js` |

- **Order**: lists show in the order they're written. Move a block to reorder.
- **Pictures** go in `public/work` or `public/film` and are written as `/work/name.webp`.
- **Missing pictures**: set `thumb` or `poster` to `null` and a marked placeholder shows instead.
- **A new development project**: copy the `workready` block and keep `stage: 'screens'`.

### Adding a video

1. Upload the full video to Google Drive and share it with "anyone with the link" (YouTube and Vimeo links work too).
2. Make a still and a silent seven-second preview, starting 12 seconds in here:

   ```bash
   ffmpeg -ss 12 -i video.mp4 -frames:v 1 -vf scale=1600:-2 public/film/my-video.webp
   ffmpeg -ss 12 -t 7 -i video.mp4 -an -vf "scale=800:-2,fps=24,format=yuv420p" -c:v libx264 -crf 30 -movflags +faststart public/film/my-video-loop.mp4
   ```
3. Add a block to `film.js` with `...files('my-video', 'What the still shows')`.

## Putting it online (Vercel)

Make a **new** Vercel project from this repository and set **Root Directory** to `portfolio`. Leave the app's own project as it is.
Then put the final address in `url` in `site.js`, so link previews work everywhere.
