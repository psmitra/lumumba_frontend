import { useEffect, useState } from 'react';
import { creators, makePost } from '../data/mock';
import { USE_API } from '../api/config';
import { loadFeed } from '../api/services';

const ES_URL = (import.meta.env.VITE_ES_URL || '').replace(/\/$/, '');
const ES_INDEX = import.meta.env.VITE_ES_INDEX || 'lumumba-posts';
const ES_KEY = import.meta.env.VITE_ES_API_KEY || '';

export const searchEngine = ES_URL ? 'elasticsearch' : USE_API ? 'api' : 'local';

/* ---------------- Elasticsearch adapter ---------------- */
function esHeaders() {
  const h = { 'Content-Type': 'application/json' };
  if (ES_KEY) h.Authorization = `ApiKey ${ES_KEY}`;
  return h;
}

async function esSearch(q, { type, from, size }) {
  const must = [
    {
      multi_match: {
        query: q,
        fields: ['title^3', 'text', 'creator.name^2', 'creator.handle'],
        fuzziness: 'AUTO',
        type: 'best_fields',
      },
    },
  ];
  const filter = type && type !== 'all' ? [{ term: { type } }] : [];
  const res = await fetch(`${ES_URL}/${ES_INDEX}/_search`, {
    method: 'POST',
    headers: esHeaders(),
    body: JSON.stringify({ from, size, query: { bool: { must, filter } }, sort: ['_score', { createdAt: 'desc' }] }),
  });
  if (!res.ok) throw new Error(`Elasticsearch error ${res.status}`);
  const data = await res.json();
  return { items: data.hits.hits.map((h) => ({ id: h._id, ...h._source })), total: data.hits.total.value };
}

/** Call after a user creates a post so it becomes searchable. */
export async function indexPost(post) {
  if (!ES_URL) return;
  const { id, creator, type, title, text, createdAt, media } = post;
  await fetch(`${ES_URL}/${ES_INDEX}/_doc/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: esHeaders(),
    body: JSON.stringify({ creator, type, title, text, createdAt, media }),
  }).catch(() => {});
}

/* ---------------- Local fallback index ---------------- */
let corpus = null;
const getCorpus = () => (corpus ??= Array.from({ length: 400 }, (_, i) => makePost(i)));

const tokens = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function score(post, qt) {
  const title = tokens(post.title);
  const text = tokens(post.text || '');
  const who = tokens(`${post.creator.name} ${post.creator.handle}`);
  let s = 0;
  for (const t of qt) {
    const hit = (words) => words.some((w) => w.startsWith(t));
    const a = hit(title);
    const b = hit(who);
    const c = hit(text);
    if (!a && !b && !c) return 0; // AND semantics
    s += (a ? 3 : 0) + (b ? 2 : 0) + (c ? 1 : 0);
  }
  return s;
}

function localSearch(q, { type, from, size, extra }) {
  const qt = tokens(q);
  const all = [...extra, ...getCorpus()]
    .filter((p) => type === 'all' || p.type === type)
    .map((p) => ({ p, s: score(p, qt) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || b.p.createdAt - a.p.createdAt);
  return { items: all.slice(from, from + size).map((r) => r.p), total: all.length };
}

/* ---------------- API-backed fallback (no search endpoint on the API yet) ---------------- */
// Pulls the latest posts through the feed API (cached briefly) and matches them in the browser.
let apiCache = { at: 0, items: [], loading: null };
async function apiCorpus() {
  if (apiCache.items.length && Date.now() - apiCache.at < 30000) return apiCache.items;
  apiCache.loading ??= (async () => {
    const items = [];
    let cursor;
    for (let i = 0; i < 10; i++) {
      let r;
      try {
        r = await loadFeed('latest', { cursor, limit: 50 });
      } catch {
        r = await loadFeed('latest', { cursor, limit: 20 });
      }
      items.push(...r.items);
      if (!r.hasMore) break;
      cursor = r.next;
    }
    apiCache = { at: Date.now(), items, loading: null };
    return items;
  })().catch((e) => {
    apiCache.loading = null;
    throw e;
  });
  return apiCache.loading;
}

async function apiSearch(q, { type, from, size, extra }) {
  const qt = tokens(q);
  const feed = await apiCorpus();
  const mine = extra.filter((p) => !feed.some((x) => x.id === p.id)); // just-posted items not in the cache yet
  const all = [...mine, ...feed]
    .filter((p) => type === 'all' || p.type === type)
    .map((p) => ({ p, s: score(p, qt) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || b.p.createdAt - a.p.createdAt);
  return { items: all.slice(from, from + size).map((r) => r.p), total: all.length };
}

/* ---------------- Public API ---------------- */
export async function searchPosts(q, { type = 'all', from = 0, size = 8, extra = [] } = {}) {
  const query = q.trim();
  if (!query) return { items: [], total: 0 };
  if (ES_URL) {
    try {
      return await esSearch(query, { type, from, size });
    } catch (e) {
      console.warn('Elasticsearch unavailable, using local index:', e.message);
    }
  }
  if (USE_API) return apiSearch(query, { type, from, size, extra });
  await new Promise((r) => setTimeout(r, 200));
  return localSearch(query, { type, from, size, extra });
}

/** People seen in the latest posts (API mode): used for @mention suggestions and links. */
export function useKnownAuthors({ fetch = false } = {}) {
  const [list, setList] = useState(() => [...new Map(apiCache.items.map((p) => [p.creator.id, p.creator])).values()]);
  useEffect(() => {
    if (!USE_API || !fetch) return;
    apiCorpus()
      .then((items) => setList([...new Map(items.map((p) => [p.creator.id, p.creator])).values()]))
      .catch(() => {});
  }, []);
  return list;
}

export function searchCreators(q) {
  const qt = tokens(q);
  if (!qt.length) return [];
  if (USE_API) {
    // authors of the posts loaded for search (filled by searchPosts)
    const seen = new Map(apiCache.items.map((p) => [p.creator.id, p.creator]));
    return [...seen.values()].filter((c) => {
      const w = tokens(`${c.name} ${c.handle}`);
      return qt.every((t) => w.some((x) => x.startsWith(t)));
    });
  }
  return creators.filter((c) => {
    const w = tokens(`${c.name} ${c.handle}`);
    return qt.every((t) => w.some((x) => x.startsWith(t)));
  });
}
