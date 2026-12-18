// Generates dist/telemetry.svg — a self-hosted GitHub stats dashboard in the
// LUCAS identity (emerald on navy). No dependencies. Run by .github/workflows/profile.yml
//   GITHUB_TOKEN=... USERNAME=LUCASS7001 node scripts/telemetry.mjs
//   node scripts/telemetry.mjs --mock      (local preview with fake data)
import { writeFileSync, mkdirSync } from "node:fs";

const USER = process.env.USERNAME || "LUCASS7001";
const MOCK = process.argv.includes("--mock");

const C = {
  bg: "#0A0F1F", panel: "#0D1528", panel2: "#111A2E", em: "#00D69A",
  forest: "#087F65", mint: "#A7F3D0", silver: "#C5D0D5", dim: "#5E7083", white: "#FFFFFF",
};
const LANG_RAMP = ["#00D69A", "#5FE6BC", "#A7F3D0", "#0FB386", "#087F65", "#3E8C7A", "#C5D0D5", "#5E7083"];
const MONO = `ui-monospace, SFMono-Regular, 'JetBrains Mono', Menlo, Consolas, 'Liberation Mono', monospace`;
const SANS = `'Segoe UI', Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : n.toLocaleString("en-US"));

async function gql(query, variables) {
  const r = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json", "User-Agent": "lucas-telemetry" },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

async function fetchData() {
  const d = await gql(`query($login:String!){ user(login:$login){
      createdAt
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      repositories(ownerAffiliations: OWNER, isFork: false, first: 100, orderBy:{field:PUSHED_AT,direction:DESC}) {
        totalCount
        nodes { stargazerCount languages(first: 10, orderBy:{field:SIZE,direction:DESC}) { edges { size node { name } } } }
      }
      contributionsCollection {
        totalCommitContributions restrictedContributionsCount
        contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      }
  }}`, { login: USER });
  const u = d.user;
  const langs = {};
  let stars = 0;
  for (const r of u.repositories.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
  }
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
  return {
    since: u.createdAt.slice(0, 4),
    followers: u.followers.totalCount, prs: u.pullRequests.totalCount, issues: u.issues.totalCount,
    repos: u.repositories.totalCount, stars,
    commits: u.contributionsCollection.totalCommitContributions + u.contributionsCollection.restrictedContributionsCount,
    total: u.contributionsCollection.contributionCalendar.totalContributions,
    days, langs,
  };
}

function mockData() {
  const days = [];
  const end = new Date();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 370; i >= 0; i--) {
    const d = new Date(end); d.setDate(d.getDate() - i);
    const wave = Math.sin(i / 23) * 3 + 4;
    days.push({ date: d.toISOString().slice(0, 10), contributionCount: rnd() < 0.18 ? 0 : Math.max(0, Math.round(wave + rnd() * 8)) });
  }
  for (let i = 0; i < 9; i++) days[days.length - 1 - i].contributionCount ||= 3;
  return {
    since: "2021", followers: 48, prs: 63, issues: 21, repos: 34, stars: 212, commits: 1384,
    total: days.reduce((a, d) => a + d.contributionCount, 0), days,
    langs: { TypeScript: 820000, JavaScript: 610000, Python: 300000, Rust: 210000, Go: 90000, "C#": 60000, Lua: 30000, Other: 20000 },
  };
}

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1, cur = 0;
  if (days[i] && days[i].contributionCount === 0) i--; // today not counted yet
  while (i >= 0 && days[i].contributionCount > 0) { cur++; i--; }
  return { cur, longest };
}

function render(D) {
  const W = 1200, H = 560;
  const { cur, longest } = streaks(D.days);
  const out = [];
  const add = (s) => out.push(s);

  add(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none">`);
  add(`<defs>
    <linearGradient id="pn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.panel2}"/><stop offset="1" stop-color="${C.panel}"/></linearGradient>
    <linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.em}" stop-opacity=".45"/><stop offset="1" stop-color="${C.em}" stop-opacity="0"/></linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.mint}"/><stop offset="1" stop-color="${C.forest}"/></linearGradient>
    <radialGradient id="rg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.em}" stop-opacity=".18"/><stop offset="1" stop-color="${C.em}" stop-opacity="0"/></radialGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <clipPath id="frame"><rect width="${W}" height="${H}" rx="20"/></clipPath>
  </defs>
  <style>
    .m{font-family:${MONO}} .s{font-family:${SANS}}
    .up{animation:up .7s cubic-bezier(.2,.8,.2,1) both}
    @keyframes up{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        .line{stroke-dasharray:2400;animation:ln 2.4s ease .4s both}
    @keyframes ln{from{stroke-dashoffset:2400}to{stroke-dashoffset:0}}
    .fill{animation:f 1s ease 1.6s both}@keyframes f{from{opacity:0}to{opacity:1}}
    .bar{transform-box:fill-box;transform-origin:left;animation:bar 1.1s cubic-bezier(.65,0,.35,1) both}
    @keyframes bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
    .pulse{animation:p 1.6s ease-in-out infinite}@keyframes p{0%,100%{opacity:1}50%{opacity:.3}}
  </style>
  <g clip-path="url(#frame)">
  <rect width="${W}" height="${H}" fill="${C.bg}"/>`);

  const panel = (x, y, w, h) => add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="url(#pn)" stroke="${C.em}" stroke-opacity=".14"/>`);
  const label = (x, y, t, anchor = "start") => add(`<text x="${x}" y="${y}" text-anchor="${anchor}" class="m" font-size="14" letter-spacing="2" fill="${C.silver}" fill-opacity=".6">${esc(t)}</text>`);

  // ── Streak panel
  panel(24, 24, 360, 290);
  label(48, 56, "STREAK");
  add(`<circle cx="204" cy="${56 + 112}" r="96" fill="url(#rg)"/>`);
  const r = 74, len = 2 * Math.PI * r, pct = Math.min(1, cur / Math.max(longest, 1));
  add(`<circle cx="204" cy="168" r="${r}" stroke="${C.panel2}" stroke-width="10"/>`);
  add(`<circle cx="204" cy="168" r="${r}" stroke="url(#ring)" stroke-width="10" stroke-linecap="round" transform="rotate(-90 204 168)" stroke-dasharray="${len.toFixed(1)}" stroke-dashoffset="${(len * (1 - Math.max(pct, 0.02))).toFixed(1)}" filter="url(#glow)"><animate attributeName="stroke-dashoffset" from="${len.toFixed(1)}" to="${(len * (1 - Math.max(pct, 0.02))).toFixed(1)}" dur="1.6s" begin="0s" fill="freeze" calcMode="spline" keySplines=".65 0 .35 1"/></circle>`);
  add(`<text x="204" y="178" text-anchor="middle" class="s up" font-size="52" font-weight="800" fill="${C.white}" style="animation-delay:.5s">${cur}</text>`);
  add(`<text x="204" y="202" text-anchor="middle" class="m up" font-size="14" letter-spacing="2" fill="${C.em}" style="animation-delay:.7s">DAY STREAK</text>`);
  add(`<g class="up" style="animation-delay:.9s"><text x="72" y="282" class="m" font-size="13" letter-spacing="2" fill="${C.silver}" fill-opacity=".6">LONGEST</text>
       <text x="72" y="302" class="s" font-size="19" font-weight="700" fill="${C.white}">${longest} days</text>
       <text x="336" y="282" text-anchor="end" class="m" font-size="13" letter-spacing="2" fill="${C.silver}" fill-opacity=".6">PAST YEAR</text>
       <text x="336" y="302" text-anchor="end" class="s" font-size="19" font-weight="700" fill="${C.white}">${fmt(D.total)} contribs</text></g>`);

  // ── Metric tiles (3 x 2)
  const tiles = [
    ["COMMITS · YEAR", D.commits], ["STARS EARNED", D.stars], ["PULL REQUESTS", D.prs],
    ["REPOSITORIES", D.repos], ["ISSUES", D.issues], ["FOLLOWERS", D.followers],
  ];
  const tx = 400, tw = 248, th = 137, gap = 16;
  tiles.forEach(([k, v], i) => {
    const x = tx + (i % 3) * (tw + gap), y = 24 + Math.floor(i / 3) * (th + gap);
    panel(x, y, tw, th);
    add(`<g class="up" style="animation-delay:${0.2 + i * 0.1}s">
      <rect x="${x + 22}" y="${y + 24}" width="18" height="3" rx="1.5" fill="${C.em}"/>
      <text x="${x + 22}" y="${y + 52}" class="m" font-size="14" letter-spacing="2" fill="${C.silver}" fill-opacity=".6">${k}</text>
      <text x="${x + 22}" y="${y + 108}" class="s" font-size="48" font-weight="800" fill="${C.white}">${fmt(v)}</text></g>`);
  });

  // ── Contribution area chart (weekly sums, last 52 weeks)
  const cx = 24, cy = 330, cw = 700, ch = 206;
  panel(cx, cy, cw, ch);
  label(cx + 24, cy + 32, "ACTIVITY · 52 WEEKS");
  add(`<circle cx="${cx + cw - 88}" cy="${cy + 28}" r="4" fill="${C.em}" class="pulse"/><text x="${cx + cw - 24}" y="${cy + 32}" text-anchor="end" class="m" font-size="14" letter-spacing="2" fill="${C.em}">LIVE</text>`);
  const weeks = [];
  for (let i = 0; i < D.days.length; i += 7) weeks.push(D.days.slice(i, i + 7).reduce((a, d) => a + d.contributionCount, 0));
  const wk = weeks.slice(-52);
  const max = Math.max(1, ...wk);
  const px = cx + 24, py = cy + 56, pw = cw - 48, ph = ch - 80;
  for (let g = 0; g <= 3; g++) add(`<path d="M${px} ${py + (ph * g) / 3}H${px + pw}" stroke="${C.silver}" stroke-opacity=".06"/>`);
  const pts = wk.map((v, i) => [px + (pw * i) / (wk.length - 1), py + ph - (ph * v) / max]);
  const smooth = pts.map((p, i) => {
    if (i === 0) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    const q = pts[i - 1], mx = (q[0] + p[0]) / 2;
    return `C${mx.toFixed(1)} ${q[1].toFixed(1)} ${mx.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  }).join("");
  add(`<path class="fill" d="${smooth}L${px + pw} ${py + ph}L${px} ${py + ph}Z" fill="url(#area)"/>`);
  add(`<path class="line" d="${smooth}" stroke="${C.em}" stroke-width="2.2" filter="url(#glow)"/>`);
  const last = pts[pts.length - 1];
  add(`<circle class="fill" cx="${last[0]}" cy="${last[1]}" r="4.5" fill="${C.mint}" filter="url(#glow)"/>`);
  add(`<text x="${px + pw}" y="${py - 10}" text-anchor="end" class="m fill" font-size="13" fill="${C.silver}" fill-opacity=".6">peak ${max}/wk</text>`);

  // ── Languages
  const lx = 740, ly = 330, lw = 436, lh = 206;
  panel(lx, ly, lw, lh);
  label(lx + 24, ly + 32, "LANGUAGES");
  const entries = Object.entries(D.langs).sort((a, b) => b[1] - a[1]);
  const top = entries.slice(0, 6);
  const rest = entries.slice(6).reduce((a, e) => a + e[1], 0);
  if (rest) top.push(["Other", rest]);
  const sum = top.reduce((a, e) => a + e[1], 0) || 1;
  let bx = lx + 24; const bw = lw - 48;
  add(`<clipPath id="lb"><rect x="${lx + 24}" y="${ly + 48}" width="${bw}" height="10" rx="5"/></clipPath><g clip-path="url(#lb)">`);
  top.forEach(([, v], i) => { const w = (bw * v) / sum; add(`<rect class="bar" style="animation-delay:${0.3 + i * 0.08}s" x="${bx.toFixed(1)}" y="${ly + 48}" width="${(w + 0.5).toFixed(1)}" height="10" fill="${LANG_RAMP[i]}"/>`); bx += w; });
  add(`</g>`);
  top.forEach(([n, v], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = lx + 24 + col * 202, y = ly + 90 + row * 30;
    add(`<g class="up" style="animation-delay:${0.6 + i * 0.07}s"><circle cx="${x + 5}" cy="${y - 4}" r="5" fill="${LANG_RAMP[i]}"/>
      <text x="${x + 18}" y="${y}" class="s" font-size="17" font-weight="600" fill="${C.white}">${esc(n)}</text>
      <text x="${x + 186}" y="${y}" text-anchor="end" class="m" font-size="15" fill="${C.silver}" fill-opacity=".7">${((100 * v) / sum).toFixed(1)}%</text></g>`);
  });

  add(`<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="19.5" stroke="${C.em}" stroke-opacity=".18"/></g></svg>`);
  return out.join("\n");
}

const data = MOCK ? mockData() : await fetchData();
mkdirSync("dist", { recursive: true });
writeFileSync("dist/telemetry.svg", render(data));
console.log("telemetry.svg written", { total: data.total, repos: data.repos, stars: data.stars });
