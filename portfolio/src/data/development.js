// Development projects, in the order they appear. Move a block up or down to reorder.
//
//   slug         short unique id, used in links (?work=slug)
//   title        name
//   category     one short line
//   summary      one or two sentences, shown on the page
//   story        optional case study: a list of { heading, text }
//   tech         list of technologies
//   thumb        { src, alt, w, h }: the main picture. Leave null to show a marked placeholder.
//   gallery      optional list of { src, alt, w, h }
//   video        optional film slug from film.js: its preview shows in the project page
//   live, github optional links
//   stage        how it's shown on the page:
//                  'screens'   picture, plus an optional `phone` picture on top (use this for new projects)
//                  'wide'      full-width picture or `loop` video
//                  'formats', 'looks'                made for one project each
//   side         'left' or 'right': where the text sits beside the picture ('screens' only)

export const development = [
  {
    slug: 'notes-jpg',
    title: 'notes.jpg',
    category: 'Web application',
    summary:
      'Turns photos of handwritten notes into a study guide. The download is one file that is a picture, a web page, a PDF and a ZIP at the same time. Rename it to switch.',
    story: [
      { heading: 'What it does', text: 'Upload photos, screenshots, scans or PDFs of your notes. The app reads them, lets you check and edit the result, then makes a summary, flashcards, a quiz and a mind map. No account needed.' },
      { heading: 'One file, four formats', text: 'The main download is valid as a JPEG, an HTML page, a PDF and a ZIP archive. Nothing is converted when you rename it: every reader finds its own part of the same bytes. Each file is checked before it is sent.' },
    ],
    tech: ['React', 'TypeScript', 'Tailwind CSS', 'Express', 'Gemini', 'Tesseract', 'pdf-lib'],
    thumb: { src: '/work/notes-home.webp', alt: 'The notes.jpg home page, where you drop photos or PDFs of your notes', w: 1600, h: 1000 },
    gallery: [
      { src: '/work/notes-html.webp', alt: 'A study guide opened as a web page, with topics, flashcards, a quiz and a mind map', w: 1600, h: 1000 },
      { src: '/work/notes-phone.webp', alt: 'The notes.jpg home page on a phone', w: 585, h: 1266 },
      { src: '/work/notes-pdf.webp', alt: 'The same notes as a printable PDF', w: 1000, h: 1414 },
    ],
    live: 'https://notes-jpg.onrender.com',
    github: 'https://github.com/GGTsuyan/notes.jpg',
    stage: 'formats',
    formats: [
      { ext: 'jpg', caption: 'A cover card for your camera roll', src: '/work/notes-card.webp', alt: 'Cover card of a biology notes file', w: 1000, h: 1250 },
      { ext: 'html', caption: 'An interactive study guide that works offline', src: '/work/notes-html.webp', alt: 'The same file as an interactive study guide', w: 1600, h: 1000 },
      { ext: 'pdf', caption: 'A reviewer to print', src: '/work/notes-pdf.webp', alt: 'The same file as a printable PDF', w: 1000, h: 1414 },
      { ext: 'zip', caption: 'Everything, unpacked', files: ['study-guide.html', 'reviewer.pdf', 'notes.docx', 'study-data.json', 'flashcards.csv', 'quiz.csv', 'README.txt'], w: 1, h: 1 },
    ],
  },
  {
    slug: 'workready',
    title: 'WorkReady',
    category: 'Job simulation for remote work',
    summary:
      'Try the job before you apply. In a three-minute First Shift at a made-up company you sort the inbox, answer a customer and get a performance review from your manager.',
    story: [
      { heading: 'The problem', text: 'Every job post asks for the one thing a first-time applicant doesn’t have: experience. WorkReady lets people practice the work first.' },
      { heading: 'How a shift goes', text: 'Emails are waiting at 9:00. New ones land while you work and priorities change. A coworker gives hints when you’re stuck, and your manager scores accuracy, professionalism and speed. Six jobs to try, free, no sign-up.' },
    ],
    tech: [],
    thumb: { src: '/work/workready.webp', alt: 'WorkReady home page, laid out as an inbox on your first morning, with a badge waiting for your name', w: 1600, h: 1000 },
    phone: { src: '/work/workready-phone.webp', alt: 'WorkReady on a phone', w: 585, h: 1266 },
    gallery: [
      { src: '/work/workready-shift.webp', alt: 'A First Shift minute by minute, from five waiting emails to the review', w: 1600, h: 1000 },
      { src: '/work/workready-paths.webp', alt: 'The career paths page', w: 1600, h: 1000 },
    ],
    video: 'workready-60',
    live: 'https://app.workready-ph.workers.dev',
    stage: 'screens',
    side: 'left',
  },
  {
    slug: 'graveyardshift',
    title: 'GraveyardShift',
    category: 'Desktop automation tool',
    summary:
      'Paste a link tonight, wake up to clips. An office of robots runs on your own PC: it finds the best moments in a long video, crops them for Shorts, Reels and TikTok, adds captions and writes the post.',
    story: [
      { heading: 'Why robots', text: 'Clipping is a dozen small jobs. Here each one belongs to a robot with a desk: Cleo cuts, Quinn checks, Pax writes the post, Cal plans the week. You can watch them work in a tiny pixel office.' },
      { heading: 'Your PC, your videos', text: 'It runs on your own Windows computer, so the videos never leave it.' },
    ],
    tech: [],
    thumb: { src: '/work/graveyardshift-site.webp', alt: 'The GraveyardShift website, with the robot office at work', w: 1600, h: 1000 },
    loop: '/film/graveyardshift-loop.mp4',
    poster: { src: '/film/graveyardshift-ad.webp', alt: 'The GraveyardShift pixel office, with robots at their desks', w: 1600, h: 900 },
    gallery: [{ src: '/work/graveyardshift-robots.webp', alt: 'Meet the robots: Cleo, Penny, Quinn, Pax, Cal and the others', w: 1600, h: 1000 }],
    video: 'graveyardshift-ad',
    live: 'https://get.graveyardshift.workers.dev',
    stage: 'wide',
  },
  {
    slug: 'gavvy',
    title: 'Gavvy Cam',
    category: 'Camera and photo editor',
    summary:
      'The camera inside a private app I built. It has its own film looks and a full editor, drawn live on the graphics chip in the browser. Every picture here went through the real thing.',
    story: [
      { heading: 'The looks', text: 'Each look is a recipe of colour mixing, curves, grain and glow. The film looks are worked out from data sheets, the digital ones from measurements and real photos.' },
      { heading: 'Why it stays private', text: 'The app around the camera is personal, so there is no public link. This is the part I can show.' },
    ],
    tech: ['React', 'WebGL 2', 'Supabase', 'Vite'],
    thumb: { src: '/work/looks/cine.webp', alt: 'Two rappers against a cloudy sky, with the Cine 800T look', w: 1280, h: 960 },
    gallery: [],
    stage: 'looks',
    looks: [
      { name: 'Gold 200', src: '/work/looks/gold.webp' },
      { name: 'Cine 800T', src: '/work/looks/cine.webp' },
      { name: 'Green 400', src: '/work/looks/green.webp' },
      { name: 'Mono 400', src: '/work/looks/mono.webp' },
      { name: 'Expired', src: '/work/looks/expired.webp' },
      { name: 'DV Tape', src: '/work/looks/dv.webp' },
    ],
    original: '/work/looks/none.webp',
  },
]
