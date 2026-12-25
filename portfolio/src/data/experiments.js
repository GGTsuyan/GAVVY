// Smaller things. Leave the list empty and the whole section disappears.
//   film                  a slug from film.js: its title, category, picture and link are used
//   or: title, kind, image { src, alt }, url
//                         (these show in the development portfolio; add side: 'film' to move one)
//   note                  one line
export const experiments = [
  { film: 'live-set', note: 'A night of live music, cut to its lights.' },
  { film: 'color-grading', note: 'The same shots, flat and finished.' },
  { film: 'before-after', note: 'One street vendor, one palette.' },
  { film: 'bw-cut', note: 'Hard contrast and projector light.' },
  { film: 'street', note: 'People and paint in muted color.' },
  { title: 'Gig Rate Calc', kind: 'Small app', note: 'Works out what a freelance editing job should cost, and remembers past quotes.', image: { src: '/work/gigrate.webp', alt: 'Gig Rate Calc pricing screen' }, url: 'https://github.com/GGTsuyan/GigRateCalc' },
  { title: 'Time-based music', kind: 'Machine learning', note: 'Playlists for the time of day, grouped by mood with Spotify data and K-means.' },
  { title: 'MealDiary', kind: 'Mobile app', note: 'A personal journal for meals and recipes, made with FlutterFlow and Firebase.' },
  { film: 'typography', note: 'Five words, five entrances.' },
]
