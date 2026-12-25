// Who you are and where to find you. Anything left as '' simply doesn't show on the site.
export const site = {
  name: 'Guillermo Gabriel Suyan',
  nameLines: ['Guillermo', 'Gabriel', 'Suyan'],
  shortName: 'Gabriel Suyan',
  url: '', // the final address, e.g. 'https://gabrielsuyan.com' (used for search engines and link previews)

  title: 'Guillermo Gabriel Suyan, developer and video editor',
  description:
    'Portfolio of Guillermo Gabriel Suyan, a Computer Science graduate from the Philippines who builds apps and interfaces, and directs and edits video.',

  available: true,
  availability: 'Available for new projects', // shown while `available` is true
  location: 'Pampanga, Philippines',
  timeZone: 'Asia/Manila',

  // The first link becomes the big one.
  contact: [
    { label: 'Email', handle: 'gabsuyan15@gmail.com', url: 'mailto:gabsuyan15@gmail.com' },
    { label: 'Instagram', handle: '@gabsuyann', url: 'https://www.instagram.com/gabsuyann' },
    { label: 'GitHub', handle: 'GGTsuyan', url: 'https://github.com/GGTsuyan' },
    { label: 'LinkedIn', handle: '', url: '' }, // TODO: add your profile link
  ],
}

export const contactLinks = site.contact.filter((c) => c.url)

// The two portfolios. The home page asks which one to open; each also has its own address to send people: /dev and /film.
//   name    what it's called
//   line    its half of the sentence on the home page, on two lines
//   intro   under your name: the first sentence is bright, the rest is muted
//   invite, see   the way in from the bottom of the other portfolio
//   reel    what plays in the frame, in this order. Slugs from development.js and film.js.
export const sides = {
  dev: {
    name: 'Development portfolio',
    short: 'Development',
    line: ['I build', 'apps,'],
    intro: ['I build apps.', 'Computer Science graduate and developer. I design the interface, write the code, and care about how both of them feel to use.'],
    title: 'Guillermo Gabriel Suyan, developer',
    description: 'Apps, interfaces and tools by Guillermo Gabriel Suyan, a Computer Science graduate and developer from the Philippines.',
    invite: 'Some days it’s code.',
    see: 'See my development work',
    reel: ['graveyardshift', 'notes-jpg', 'workready'],
  },
  film: {
    name: 'Creative portfolio',
    short: 'Creative',
    line: ['and I make', 'videos.'],
    intro: ['I make videos.', 'I direct, shoot, edit and color: music videos, ads, and whatever an idea turns into.'],
    title: 'Guillermo Gabriel Suyan, video editor and director',
    description: 'Music videos, ads and edits by Guillermo Gabriel Suyan, a video editor and director from the Philippines.',
    invite: 'Some days it’s a cut.',
    see: 'See my creative work',
    reel: ['dancing-on-my-own', 'fake-plastic-trees', 'need-ur-luvin', 'kopi', 'puro-paldo'],
  },
}
export const otherSide = (side) => (side === 'film' ? 'dev' : 'film')
