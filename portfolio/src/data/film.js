// Videos, in the order they appear. The site plays a short silent preview; clicking opens the full video at `url`.
//
//   slug, title, category
//   group     'feature'     the large ones
//             'reel'        the sideways strip (ads and promos)
//             'experiment'  only shown where experiments.js or development.js mentions it
//   url       where the full video is: Google Drive (shared with "anyone with the link"), YouTube, Vimeo, anything
//   ratio     width / height, e.g. 16 / 9, 4 / 3 or 9 / 16
//   poster    { src, alt }: a still in public/film. Leave null to show a marked placeholder.
//   preview   a few silent seconds in public/film. README.md has the command that makes one.
//   credits   optional, one short line

const drive = (id) => `https://drive.google.com/file/d/${id}/view`
const files = (name, alt) => ({ poster: { src: `/film/${name}.webp`, alt }, preview: `/film/${name}-loop.mp4` })

export const film = [
  {
    slug: 'dancing-on-my-own', title: 'Dancing On My Own', category: 'Music video', group: 'feature', ratio: 16 / 9,
    credits: 'Directed by Gabriel Suyan. Edited with Lourenie Gagui.',
    url: drive('1f7Vig9UgNGBtLbe06eXgG9QTNOwv_g62'),
    ...files('dancing-on-my-own', 'Three figures stand apart in a gutted building, lit orange'),
  },
  {
    slug: 'fake-plastic-trees', title: 'Fake Plastic Trees', category: 'Music video', group: 'feature', ratio: 16 / 9,
    credits: 'Camera and edit by Gabriel Suyan. Directed by Vince Cuevas.',
    url: drive('1sQuPh-NOQZbB3naIlRWgj4id6uzN4l7J'),
    ...files('fake-plastic-trees', 'Two people on a steel staircase under one cold tube light'),
  },
  {
    slug: 'need-ur-luvin', title: 'Need Ur Luvin', category: 'Music video, theyhatechan + 2hotty', group: 'feature', ratio: 4 / 3,
    credits: 'Directed with phoenixriver. Photography by Gabriel Suyan.',
    url: drive('1xF5Z76GfEh5UoCIM-5etRU-PjdV_rlLK'),
    ...files('need-ur-luvin', 'Two rappers seen from below against a washed-out sky'),
  },
  {
    slug: 'raison-detre', title: 'Raison d’être', category: 'Teaser, Chanchan', group: 'feature', ratio: 16 / 9,
    credits: 'A film by Chanchan and Gabriel Suyan. Screenplay by Gabriel Suyan, directed by Christian Ocampo.',
    url: drive('1GGpjOzdhS0a9yRnxPoU4lbD70f9oBYCv'),
    ...files('raison-detre', 'A man in a blue shirt alone on empty bleachers at dusk'),
  },
  {
    slug: 'pass-it-back', title: 'Pass It Back!', category: 'Music video, Chanchan', group: 'feature', ratio: 16 / 9,
    url: drive('1FV_Rm0hjHtnzNSq7cxh10vttRiqSc0Yd'),
    ...files('pass-it-back', 'A man leans on his hand in a green chair between large plants'),
  },
  {
    slug: 'puro-paldo', title: 'Puro Paldo', category: 'Teaser, Chanchan', group: 'feature', ratio: 16 / 9,
    credits: 'Shot by Ria.',
    url: drive('1YHCLq9TSwdlblLi7uPKIblmpjjrgUv9r'),
    ...files('puro-paldo', 'A man in a black hoodie walks past parking signs in Japan at night'),
  },

  { slug: 'kopi', title: 'Kopi', category: 'Coffee shop ad', group: 'reel', ratio: 2.35, url: drive('1KUnS_vmanM5uyeENz9o8KM5Cor2WwxDG'), ...files('kopi', 'Espresso poured over iced milk in a Kopi cup') },
  { slug: 'workready-launch', title: 'WorkReady: clock in', category: 'Vertical ad', group: 'reel', ratio: 9 / 16, url: drive('1Q9DEGrRhYhixC7NdToBw4JZ7Ujpc5iLf'), ...files('workready-launch', 'A phone showing a performance review, under the words Get reviewed like it’s real') },
  { slug: 'graveyardshift-ad', title: 'GraveyardShift', category: 'Product ad', group: 'reel', ratio: 16 / 9, url: drive('19K5Xc1GYYityeLjzdjqb_zhBE2h5m7uS'), poster: { src: '/film/graveyardshift-ad.webp', alt: 'A pixel office of robots at night' }, preview: '/film/graveyardshift-loop.mp4' },
  { slug: 'workready-reel', title: 'WorkReady: your first shift', category: 'Vertical ad', group: 'reel', ratio: 9 / 16, url: drive('1qUBqm9cs5Xko3JMnjjUSuGlm3lOt_XG0'), ...files('workready-reel', 'App screens under the words Every path, its own work') },
  { slug: 'notes-ad', title: 'notes.jpg', category: 'Product ad', group: 'reel', ratio: 1078 / 802, url: drive('1KBdldAFUxw-Y4UcYsSH2EFDot92uimtI'), ...files('notes-ad', 'A window listing everything inside notes.zip') },
  { slug: 'workready-60', title: 'WorkReady in 60 seconds', category: 'Launch film', group: 'reel', ratio: 16 / 9, url: drive('13tnGd084jVemxDgOXHfZTLFGBLTchdeN'), ...files('workready-60', 'The WorkReady inbox during a shift') },

  { slug: 'live-set', title: 'Live set, after dark', category: 'Event edit', group: 'experiment', ratio: 16 / 9, url: drive('13G_J3HPjqWUNDZBleu8DqqDS1gxeGqia'), ...files('live-set', 'A performer in red stage light') },
  { slug: 'color-grading', title: 'The Beauty of Color Grading', category: 'Before and after', group: 'experiment', ratio: 16 / 9, url: drive('1MA0Pm6xlDwgBlirQDiviPuXvdZilXELn'), ...files('color-grading', 'A woman reading in a café, half flat and half graded') },
  { slug: 'before-after', title: 'Night into green', category: 'Color grade', group: 'experiment', ratio: 9 / 16, url: drive('194KYzlkcm2a55pn0M1fiGEk1EDFr9U4s'), ...files('before-after', 'A street vendor at night, graded deep green') },
  { slug: 'bw-cut', title: 'Need Ur Luvin, in black and white', category: 'Short cut', group: 'experiment', ratio: 4 / 3, url: drive('1NVzX6JFwDnUl038kxKCLP7cq4-NPOd3q'), ...files('bw-cut', 'Two people under a white sky, in hard black and white') },
  { slug: 'street', title: 'Market day', category: 'Street edit', group: 'experiment', ratio: 4 / 3, url: drive('1wnjDg7CSubhBpOOdZDCzQn9wc9Zd4yWE'), ...files('street', 'A woman spray-painting a post at an outdoor market') },
  { slug: 'typography', title: 'Kinetic type', category: 'Motion test', group: 'experiment', ratio: 16 / 9, url: drive('1CoGHGkBzOucNYMjZd55krVWF-FJOscHA'), ...files('typography', 'The words Pure taste on white') },
]
