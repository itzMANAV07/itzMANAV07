// Reads public data from the GitHub GraphQL API and saves it to profile/data/github.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set, so nothing was fetched. The cards will use sample data.');
  process.exit(0);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GraphQL error: ${JSON.stringify(json.errors || json.message)}`);
  return json.data;
}

try {
  const login = cfg.username;
  const base = await gql(`query($login:String!){ user(login:$login){
      followers{ totalCount } pullRequests{ totalCount } issues{ totalCount }
      contributionsCollection{ contributionYears
        contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } } } }`, { login });
  const u = base.user;

  // commits, year by year (a contributions collection covers at most one year)
  const years = u.contributionsCollection.contributionYears;
  const aliases = years.map((y) => `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z", to:"${y}-12-31T23:59:59Z"){ totalCommitContributions }`).join('\n');
  const perYear = (await gql(`query($login:String!){ user(login:$login){ ${aliases} } }`, { login })).user;
  const commits = years.reduce((a, y) => a + perYear[`y${y}`].totalCommitContributions, 0);

  // owned, non-fork repos: stars and language sizes
  let after = null, repos = 0, stars = 0; const langs = new Map();
  do {
    const d = (await gql(`query($login:String!,$after:String){ user(login:$login){
        repositories(first:100, after:$after, ownerAffiliations:OWNER, isFork:false){ totalCount pageInfo{ hasNextPage endCursor }
          nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } } } } }`, { login, after })).user.repositories;
    repos = d.totalCount;
    for (const n of d.nodes) {
      stars += n.stargazerCount;
      for (const e of n.languages.edges) {
        const l = langs.get(e.node.name) || { name: e.node.name, color: e.node.color, size: 0 };
        l.size += e.size; langs.set(e.node.name, l);
      }
    }
    after = d.pageInfo.hasNextPage ? d.pageInfo.endCursor : null;
  } while (after);

  const cal = u.contributionsCollection.contributionCalendar;
  const out = {
    login, fetchedAt: new Date().toISOString(),
    totals: { commits, prs: u.pullRequests.totalCount, issues: u.issues.totalCount, stars, repos, followers: u.followers.totalCount },
    calendar: { total: cal.totalContributions,
      weeks: cal.weeks.map((w) => ({ days: w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })) })) },
    languages: [...langs.values()].sort((a, b) => b.size - a.size),
  };
  fs.mkdirSync(path.join(here, 'data'), { recursive: true });
  fs.writeFileSync(path.join(here, 'data/github.json'), JSON.stringify(out));
  console.log(`Saved profile/data/github.json (${commits} commits, ${repos} repos, ${out.languages.length} languages).`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
