export const MOODS = [
  { e: '🥰', k: 'Loved' }, { e: '😊', k: 'Happy' }, { e: '😌', k: 'Calm' }, { e: '🤩', k: 'Excited' }, { e: '😴', k: 'Tired' },
  { e: '🥺', k: 'Missing you' }, { e: '😔', k: 'Low' }, { e: '😤', k: 'Stressed' }, { e: '🤒', k: 'Unwell' }, { e: '😋', k: 'Hungry' },
]

// t: the notification ("Gab is thinking of you"); s: what the sender sees ("Sent to Avi: thinking of you")
export const NUDGES = [
  { e: '💭', t: 'is thinking of you', s: 'thinking of you' },
  { e: '🫂', t: 'sent you a hug', s: 'a hug' },
  { e: '😘', t: 'sent you a kiss', s: 'a kiss' },
  { e: '🥺', t: 'misses you', s: 'I miss you' },
  { e: '☀️', t: 'says good morning', s: 'good morning' },
  { e: '🌙', t: 'says goodnight', s: 'goodnight' },
]

// One question per day, same for both of you
export const QUESTIONS = [
  'What place would you like to visit together?',
  'What is a favorite memory we share?',
  'What is something small I do that you love?',
  'Where do you see us in five years?',
  'What should we do next weekend?',
  'What was your first impression of me?',
  'Which song reminds you of us?',
  'What is a dream you have not told me about yet?',
  'What is your idea of a perfect lazy day together?',
  'What made you smile today?',
  'What is one thing you want us to get better at?',
  'What food should we learn to cook together?',
  'When did you first know you liked me?',
  'What is a tradition you want us to start?',
  'What do you need more of from me right now?',
  'Which day with me would you relive?',
  'What is something you are proud of me for?',
  'What would our dream home look like?',
  'What scares you most about the future, and how can I help?',
  'What movie should we watch next?',
  'What compliment do you never get tired of hearing?',
  'If we had a free week and no budget, what would we do?',
  'What is your love language this week?',
  'What was the funniest moment we have had?',
  'What is one thing on your bucket list we can do this year?',
  'How do you like to be comforted when you are sad?',
  'What do you think we do better than most couples?',
  'Which of my habits is secretly cute?',
  'What should our next date be?',
  'What is something new you want to try together?',
  'Describe us in three words.',
  'What small gift would make your day?',
  'What is a childhood memory you want me to know?',
  'What does a perfect anniversary look like to you?',
  'What is the best advice you have ever received?',
  'What would you name our future pet?',
  'When do you feel closest to me?',
  'What are you looking forward to this month?',
  'What is something you want to tell me but keep forgetting?',
  'What is one rule our relationship should always keep?',
]

export const LIST_KINDS = [
  { key: 'dates', label: 'Date ideas', emoji: '🌙', placeholder: 'Picnic at sunset' },
  { key: 'bucket', label: 'Bucket list', emoji: '✨', placeholder: 'See the northern lights' },
  { key: 'movies', label: 'Watch', emoji: '🎬', placeholder: 'Movie or series' },
  { key: 'food', label: 'Eat', emoji: '🍜', placeholder: 'Restaurant or dish to try' },
  { key: 'places', label: 'Places', emoji: '📍', placeholder: 'Place to visit' },
  { key: 'gifts', label: 'Gift ideas', emoji: '🎁', placeholder: 'Something they would love' },
]

export const SEED_DATES = [
  'Cook a new recipe together', 'Sunrise walk and coffee', 'Movie marathon with blanket fort', 'Visit a museum',
  'Stargazing night', 'Try a new cafe', 'Picnic in the park', 'Karaoke night', 'Write each other letters', 'Bake something sweet',
]

export const SYMPTOMS = ['Cramps', 'Headache', 'Bloating', 'Tender breasts', 'Acne', 'Backache', 'Fatigue', 'Nausea', 'Cravings', 'Insomnia', 'Dizziness', 'Diarrhea']
export const CYCLE_MOODS = ['Calm', 'Happy', 'Energetic', 'Sensitive', 'Irritable', 'Anxious', 'Sad', 'Mood swings', 'Low libido', 'High libido']
export const DISCHARGE = ['None', 'Sticky', 'Creamy', 'Egg white', 'Watery', 'Unusual']
export const INTIMACY = ['None', 'Protected', 'Unprotected']

export const EVENT_EMOJI = ['🎂', '💍', '❤️', '✈️', '🎉', '🍽️', '🎬', '📅', '🏥', '🎓']
