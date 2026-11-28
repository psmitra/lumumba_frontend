// Mock data layer. Replace the bodies of these functions with real API calls later.
export const creators = [
  { id: 'c1', name: 'Studio Green', handle: 'studiogreen', color: '#1f8a4c' },
  { id: 'c2', name: 'Nature Lens', handle: 'naturelens', color: '#c2410c' },
  { id: 'c3', name: 'The Daily Muse', handle: 'thedailymuse', color: '#7c3aed' },
  { id: 'c4', name: 'Kofi Reels', handle: 'kofireels', color: '#0e7490' },
  { id: 'c5', name: 'Amara Writes', handle: 'amarawrites', color: '#be185d' },
  { id: 'c6', name: 'Sahel Stories', handle: 'sahelstories', color: '#a16207' },
  { id: 'c7', name: 'Nile Frames', handle: 'nileframes', color: '#1d4ed8' },
  { id: 'c8', name: 'Savannah Script Lab', handle: 'savannahscripts', color: '#4d7c0f' },
];

export const ME = { id: 'me', name: 'Ambar', handle: 'ambar', color: '#1a5bd8' };

const TV = 'https://test-videos.co.uk/vids/';
// same clip in several resolutions; the player shows a quality menu when more than one is given
const multi = (slug, file, size1080 = '5MB') => [
  { label: '1080p', src: `${TV}${slug}/mp4/h264/1080/${file}_1080_10s_${size1080}.mp4` },
  { label: '720p', src: `${TV}${slug}/mp4/h264/720/${file}_720_10s_5MB.mp4` },
  { label: '360p', src: `${TV}${slug}/mp4/h264/360/${file}_360_10s_1MB.mp4` },
];
const VIDEOS = [
  [multi('bigbuckbunny', 'Big_Buck_Bunny'), 'A quiet moment outdoors'],
  [multi('jellyfish', 'Jellyfish'), 'Jellyfish drift'],
  [multi('sintel', 'Sintel'), 'Sintel, a journey'],
  [multi('bigbuckbunny', 'Big_Buck_Bunny'), 'Bunny morning'],
  [multi('jellyfish', 'Jellyfish'), 'Under the waves'],
  [multi('sintel', 'Sintel'), 'The long road'],
];
const PICS = ['Morning light', 'Golden hour', 'River bend', 'City rooftops', 'Market colours', 'Desert wind', 'Lake mirror', 'Old town doors'];
const SCRIPTS = [
  ['script-forest.pdf', 'pdf', 'The Forest Stream - short film script'],
  ['script-city.pdf', 'pdf', 'Lagos After Dark - radio drama'],
  ['pitch.docx', 'docx', 'Creative ideas pitch (doc)'],
];
const BLURBS = [
  'Sometimes all we need is a little time in nature. A short escape by the forest stream.',
  'Small moments, big ideas. Inspiration can come from anywhere.',
  'The world looks different when the day begins.',
  'Sharing something I have been working on for a while. Tell me what you think!',
  'Connect, create, explore. A more inspired internet together.',
];
const TYPE_PATTERN = ['video', 'picture', 'script', 'picture', 'video', 'text', 'picture', 'script', 'video', 'picture'];
export const MAX_INDEX = 1000;

export function makePost(i) {
  const type = TYPE_PATTERN[i % TYPE_PATTERN.length];
  const creator = creators[(i * 3 + (i >> 2)) % creators.length];
  const base = {
    id: `p-${i}`,
    creator,
    type,
    text: BLURBS[i % BLURBS.length],
    createdAt: Date.now() - i * 37 * 60 * 1000,
    likes: (i * 37) % 900,
    comments: (i * 11) % 60,
    commentList: [],
  };
  if (type === 'video') {
    const [file, title] = VIDEOS[i % VIDEOS.length];
    return { ...base, title, media: { src: Array.isArray(file) ? file[1].src : file, sources: Array.isArray(file) ? file : undefined, poster: `https://picsum.photos/seed/lv${i}/1280/720` } };
  }
  if (type === 'picture') {
    const count = i % 7 === 3 ? 3 : i % 7 === 6 ? 2 : 1;
    const images = Array.from({ length: count }, (_, k) => ({
      src: `https://picsum.photos/seed/lp${i}-${k}/1200/${k % 2 ? 1500 : 900}`,
      w: 1200,
      h: k % 2 ? 1500 : 900,
    }));
    return { ...base, title: PICS[i % PICS.length], media: { images } };
  }
  if (type === 'script') {
    const [file, kind, title] = SCRIPTS[i % SCRIPTS.length];
    return { ...base, title, media: { src: `/samples/${file}`, kind, name: file } };
  }
  return { ...base, title: BLURBS[(i + 1) % BLURBS.length].slice(0, 40), text: BLURBS[(i + 2) % BLURBS.length], media: null };
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Cursor based page loader. `cursor` is the next index to scan.
 * type: 'all' | 'video' | 'picture' | 'script'
 */
export async function fetchPosts({ type = 'all', creatorId = null, cursor = 0, limit = 6 }) {
  await delay(450);
  const items = [];
  let i = cursor;
  while (items.length < limit && i < MAX_INDEX) {
    const p = makePost(i++);
    if (type !== 'all' && p.type !== type) continue;
    if (creatorId && p.creator.id !== creatorId) continue;
    items.push(p);
  }
  return { items, next: i, hasMore: i < MAX_INDEX };
}

export function getPostById(id) {
  const m = /^p-(\d+)$/.exec(id);
  return m ? makePost(Number(m[1])) : null;
}

// ---- everyone who can be @mentioned or visited (creators + regular members) ----
const PEOPLE = ['Amina Diallo', 'Kwame Mensah', 'Zuri Okafor', 'Tendai Moyo', 'Lerato Nkosi', 'Chidi Eze', 'Fatou Sow', 'Jabari Otieno', 'Nia Abara', 'Sekou Traore', 'Imani Kamau', 'Tariq Hassan', 'Ayo Balogun', 'Wanjiru Njeri', 'Obinna Udo', 'Halima Yusuf'];
const PCOLORS = ['#1f8a4c', '#c2410c', '#7c3aed', '#0e7490', '#be185d', '#a16207', '#1d4ed8', '#4d7c0f'];
export const people = PEOPLE.map((name, k) => ({ id: `u${k}`, name, handle: name.toLowerCase().replace(/\s+/g, ''), color: PCOLORS[k % PCOLORS.length] }));
export const directory = [...creators, ...people];
export const findUser = (id) => (id === ME.id ? ME : directory.find((u) => u.id === id));

// Hand written comments on post p-9 so the seed notifications can point at a real comment / reply.
export const commentOverrides = {
  'p-9': {
    s3: { who: people[1], text: '@Ambar this reminds me of the garden we visited last spring!' },
    s6: { who: ME, text: 'Beautiful shot, where was this taken?', likes: 3 },
    s6r0: { who: people[2], text: '@Ambar It was taken near the lake, you should go!' },
  },
};
