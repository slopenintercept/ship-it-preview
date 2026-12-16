// Records GitHub's per-file download totals once a day and writes the summary on the
// download-counts branch. Usage: node count.mjs <folder holding that branch>
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = 'slopenintercept/ship-it-preview';
const LOG_HEADER = 'date_utc,tag,file,download_count';
const KINDS = {
  windows: { label: 'Windows installer', system: 'Windows', match: /-Setup\.exe$/i },
  mac: { label: 'Mac app (.dmg)', system: 'Mac', match: /-mac-.*\.dmg$/i },
  'mac-update': { label: 'Mac in-app update (.zip)', system: 'Mac', match: /-mac-.*\.zip$/i },
};
const WHO = ['owner', 'release-check'];
const DAYS_SHOWN = 31;

const kindOf = (file) => Object.keys(KINDS).find((k) => KINDS[k].match.test(file));
const versionOf = (tag) => tag.replace(/^v/, '');
const key = (tag, file) => `${tag}\n${file}`;

export function addReading(logText, date, releases) {
  const lines = (logText.trim() || LOG_HEADER).split(/\r?\n/);
  const have = new Set(
    lines.slice(1).map((l) => l.split(',')).filter((c) => c[0] === date).map((c) => key(c[1], c[2])),
  );
  for (const release of releases) {
    // A token that can write sees draft releases, and this log is public.
    if (release.draft) continue;
    for (const asset of release.assets) {
      // The first reading of a day stands, so a manual run does not move that day's boundary.
      if (have.has(key(release.tag_name, asset.name))) continue;
      lines.push([date, release.tag_name, asset.name, asset.download_count].join(','));
    }
  }
  return lines.join('\n') + '\n';
}

export function parseOurs(text) {
  const entries = [];
  const unread = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (i === 0 || !line.trim()) return;
    const [date, version, file, howMany, who] = line.split(',').map((c) => c.trim());
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(date) && version && Object.hasOwn(KINDS, file ?? '')
      && /^\d+$/.test(howMany ?? '') && WHO.includes(who);
    if (ok) entries.push({ date, version: versionOf(version), kind: file, count: Number(howMany), who });
    else unread.push(i + 1);
  });
  return { entries, unread };
}

export function tally(logText, entries) {
  const rows = logText.trim().split(/\r?\n/).slice(1).map((l) => {
    const [date, tag, file, count] = l.split(',');
    return { date, tag, file, count: Number(count) };
  });
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  const files = new Map();
  for (const r of rows) {
    const k = key(r.tag, r.file);
    if (!files.has(k)) {
      files.set(k, { tag: r.tag, file: r.file, kind: kindOf(r.file), readings: new Map() });
    }
    files.get(k).readings.set(r.date, r.count);
  }
  for (const f of files.values()) {
    const mine = entries
      .filter((e) => e.version === versionOf(f.tag) && e.kind === f.kind)
      .sort((a, b) => a.date.localeCompare(b.date));
    Object.assign(f, { days: new Map(), total: 0, ours: 0, outside: 0 });
    let previous = 0;
    let waiting = 0;
    let next = 0;
    for (const date of dates) {
      while (next < mine.length && mine[next].date <= date) waiting += mine[next++].count;
      if (!f.readings.has(date)) continue;
      const total = f.readings.get(date);
      // A lower total means the file was uploaded again and GitHub restarted its counter.
      const rise = total >= previous ? total - previous : total;
      // One of ours that GitHub has not counted yet waits for a later rise, so no day goes below zero.
      const ours = Math.min(waiting, rise);
      waiting -= ours;
      f.days.set(date, { total, rise, ours, outside: rise - ours });
      f.ours += ours;
      f.outside += rise - ours;
      f.total = total;
      previous = total;
    }
    f.listed = mine.reduce((n, e) => n + e.count, 0);
  }
  return { dates, files: [...files.values()] };
}

const day = (iso) => new Date(`${iso}T00:00:00Z`)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const newestFirst = (a, b) => b.localeCompare(a, 'en', { numeric: true });
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const labelOf = (f) => KINDS[f.kind]?.label ?? f.file;

export function summary(logText, oursText) {
  const { entries, unread } = parseOurs(oursText);
  const { dates, files } = tally(logText, entries);
  files.sort((a, b) => newestFirst(a.tag, b.tag) || a.file.localeCompare(b.file));
  const first = dates[0];
  const last = dates.at(-1);
  const tags = [...new Set(files.map((f) => f.tag))];
  const out = [];

  out.push('# Ship It Studio downloads', '');
  out.push(`**About ${sum(files, (f) => f.outside)} downloads by other people so far**, as of ${day(last)}.`, '');
  out.push('GitHub does not say who downloaded a file. "Other people" is GitHub\'s count minus the downloads of our own that are listed below, so it is an estimate: it still includes bots, repeat downloads, in-app updates, and any download of ours that nobody listed.', '');

  out.push('## Downloads by other people, each day', '');
  out.push('A day runs from one morning\'s reading (about 11:17 UTC) to the next, and is listed under the date it ended.', '');
  out.push('| Day | Version | Windows | Mac |', '|---|---|---:|---:|');
  for (const date of dates.slice(-DAYS_SHOWN).reverse()) {
    const label = date === first ? `${day(date)} (everything before the log began)` : day(date);
    let any = false;
    for (const tag of tags) {
      const here = files.filter((f) => f.tag === tag && f.days.has(date));
      const of = (system) => sum(here.filter((f) => KINDS[f.kind]?.system === system), (f) => f.days.get(date).outside);
      if (!of('Windows') && !of('Mac')) continue;
      out.push(`| ${label} | ${versionOf(tag)} | ${of('Windows')} | ${of('Mac')} |`);
      any = true;
    }
    if (!any) out.push(`| ${label} | all | 0 | 0 |`);
  }
  out.push('', 'Mac is the .dmg and the in-app update .zip together.', '');

  out.push('## Each file', '');
  out.push(dates.length > 1
    ? `Changes are since the reading of ${day(dates.at(-2))}.`
    : 'This is the first reading, so there is no change to show yet.', '');
  out.push('| Version | File | Other people | Change | Ours | GitHub\'s total | Change |', '|---|---|---:|---:|---:|---:|---:|');
  for (const f of files) {
    const today = f.days.get(last);
    const change = (n) => (dates.length < 2 || !today ? '–' : n > 0 ? `+${n}` : '0');
    out.push(`| ${versionOf(f.tag)} | ${labelOf(f)} | ${f.outside} | ${change(today?.outside)} | ${f.ours} | ${f.total} | ${change(today?.rise)} |`);
  }
  out.push(`| **All** | | **${sum(files, (f) => f.outside)}** | | **${sum(files, (f) => f.ours)}** | **${sum(files, (f) => f.total)}** | |`, '');

  out.push('## Our own downloads', '');
  for (const who of WHO) {
    const n = sum(entries.filter((e) => e.who === who), (e) => e.count);
    out.push(`- ${who === 'owner' ? 'By the owner' : 'Release checks'}: ${n} listed.`);
  }
  for (const f of files.filter((f) => f.listed > f.ours)) {
    out.push(`- ${versionOf(f.tag)} ${labelOf(f)}: ${f.listed - f.ours} listed but not subtracted, because GitHub's count has not risen by that much yet.`);
  }
  for (const e of entries.filter((e) => !files.some((f) => versionOf(f.tag) === e.version && f.kind === e.kind))) {
    out.push(`- A line for ${e.version} ${e.kind} matches no file in the log.`);
  }
  if (unread.length) {
    const one = unread.length === 1;
    out.push(`- **${one ? 'Line' : 'Lines'} ${unread.join(', ')} of our-downloads.csv could not be read, so nothing was subtracted for ${one ? 'it' : 'them'}.** Check the format below.`);
  }
  out.push('', 'The list is [our-downloads.csv](our-downloads.csv), with a note on each line saying how it is known.', '');
  out.push('To leave out another download of ours, add one line to the end of that file, for example:', '');
  out.push('```', `${last},1.2.18,windows,1,owner`, '```', '');
  out.push('That is: date, version, file (`windows`, `mac` or `mac-update`), how many, and who (`owner` or `release-check`). A note can follow. This page updates on the next daily run, or right away from **Actions → Download counts → Run workflow**.', '');
  out.push(`GitHub's raw totals, one line per file per day and never adjusted, are in [download-counts.csv](download-counts.csv).`);
  return out.join('\n') + '\n';
}

async function fetchReleases() {
  const all = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`, {
      headers: {
        accept: 'application/vnd.github+json',
        ...(process.env.GITHUB_TOKEN && { authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
      },
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status} for the release list`);
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: node count.mjs <folder holding the download-counts branch>');
  const releases = await fetchReleases();
  if (!releases.some((r) => !r.draft && r.assets.length)) throw new Error('GitHub listed no published files');
  const logPath = join(dir, 'download-counts.csv');
  const oursPath = join(dir, 'our-downloads.csv');
  if (!existsSync(oursPath)) copyFileSync(new URL('./our-downloads.seed.csv', import.meta.url), oursPath);
  const before = existsSync(logPath) ? readFileSync(logPath, 'utf8') : '';
  const log = addReading(before, new Date().toISOString().slice(0, 10), releases);
  writeFileSync(logPath, log);
  writeFileSync(join(dir, 'README.md'), summary(log, readFileSync(oursPath, 'utf8')));
}
