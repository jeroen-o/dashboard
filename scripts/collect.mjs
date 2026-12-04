// Verzamelt gebruiksstatistieken van alle eigen GitHub-repos en bouwt index.html.
// Draait in GitHub Actions (Node 20+), geen dependencies.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
await mkdir('data', { recursive: true });

const PAT = process.env.GH_STATS_TOKEN;
const TOKEN = PAT || process.env.GITHUB_TOKEN;
const OWNER = process.env.GITHUB_REPOSITORY_OWNER;
const LIMITED = !PAT; // zonder PAT: alleen publieke repos, geen traffic-data
const INCLUDE_PRIVATE = (process.env.INCLUDE_PRIVATE || 'false') === 'true';
const EXCLUDE = (process.env.EXCLUDE_REPOS || '').split(',').map(s => s.trim()).filter(Boolean);
if (!TOKEN) { console.error('Geen token'); process.exit(1); }
if (LIMITED) console.warn('GH_STATS_TOKEN ontbreekt: beperkte modus (publieke repos, geen bezoekersdata)');

const API = 'https://api.github.com';
const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'repo-usage-dashboard' };

async function gh(path, { all = false } = {}) {
  let url = path.startsWith('http') ? path : API + path;
  const out = [];
  while (url) {
    const r = await fetch(url, { headers });
    if (r.status === 204 || r.status === 404 || r.status === 409) return all ? out : null;
    if (r.status === 403 && !all) { console.warn(`403 op ${path}`); return null; }
    if (!r.ok) throw new Error(`${r.status} ${url}: ${await r.text()}`);
    const body = await r.json();
    if (!all) return body;
    out.push(...body);
    const m = /<([^>]+)>;\s*rel="next"/.exec(r.headers.get('link') || '');
    url = m ? m[1] : null;
  }
  return out;
}

async function commitCount(full, since) {
  const r = await fetch(`${API}/repos/${full}/commits?since=${since}&per_page=1`, { headers });
  if (!r.ok) return 0;
  const body = await r.json();
  const m = /[?&]page=(\d+)>;\s*rel="last"/.exec(r.headers.get('link') || '');
  return m ? Number(m[1]) : body.length;
}

const today = new Date().toISOString().slice(0, 10);
const since30 = new Date(Date.now() - 30 * 864e5).toISOString();

const me = LIMITED ? { login: OWNER } : await gh('/user');
let repos = LIMITED
  ? await gh(`/users/${OWNER}/repos?type=owner&per_page=100`, { all: true })
  : await gh('/user/repos?affiliation=owner&per_page=100', { all: true });
repos = repos.filter(r => (INCLUDE_PRIVATE || !r.private) && !EXCLUDE.includes(r.name));

let history = {};
try { history = JSON.parse(await readFile('data/history.json', 'utf8')); } catch {}

const rows = [];
for (const r of repos) {
  const full = r.full_name;
  const none = Promise.resolve(null);
  const [views, clones, refs, paths, commits30] = await Promise.all([
    LIMITED ? none : gh(`/repos/${full}/traffic/views`),
    LIMITED ? none : gh(`/repos/${full}/traffic/clones`),
    LIMITED ? none : gh(`/repos/${full}/traffic/popular/referrers`),
    LIMITED ? none : gh(`/repos/${full}/traffic/popular/paths`),
    commitCount(full, since30),
  ]);
  const h = history[r.name] ||= {};
  for (const v of views?.views || []) { const d = v.timestamp.slice(0, 10); (h[d] ||= {}).v = v.count; h[d].vu = v.uniques; }
  for (const c of clones?.clones || []) { const d = c.timestamp.slice(0, 10); (h[d] ||= {}).c = c.count; h[d].cu = c.uniques; }
  rows.push({
    name: r.name, url: r.html_url, private: r.private, fork: r.fork, archived: r.archived,
    description: r.description || '', language: r.language || '', homepage: r.homepage || '',
    pages: r.has_pages ? `https://${me.login.toLowerCase()}.github.io/${r.name}/` : '',
    stars: r.stargazers_count, forks: r.forks_count, watchers: r.subscribers_count ?? r.watchers_count,
    issues: r.open_issues_count, size: r.size, created: r.created_at, pushed: r.pushed_at,
    views14: views?.count ?? null, uniques14: views?.uniques ?? null,
    clones14: clones?.count ?? null, cloners14: clones?.uniques ?? null,
    commits30,
    referrers: (refs || []).slice(0, 5).map(x => ({ s: x.referrer, n: x.count, u: x.uniques })),
    paths: (paths || []).slice(0, 5).map(x => ({ p: x.path, n: x.count, u: x.uniques })),
  });
  process.stdout.write('.');
}
console.log(`\n${rows.length} repos verwerkt`);

// Houd alleen repos bij die nog bestaan (niet opschonen in beperkte modus)
if (!LIMITED) for (const k of Object.keys(history)) if (!rows.find(r => r.name === k)) delete history[k];
await writeFile('data/history.json', JSON.stringify(history));

const data = { generated: new Date().toISOString(), user: me.login, includePrivate: INCLUDE_PRIVATE && !LIMITED, limited: LIMITED, repos: rows, history };
await writeFile('data/latest.json', JSON.stringify(data, null, 1));

const tpl = await readFile('scripts/template.html', 'utf8');
const json = JSON.stringify(data).replace(/</g, '\\u003c');
await writeFile('index.html', tpl.replace('/*__DATA__*/null', json));
console.log('index.html gebouwd', today);
