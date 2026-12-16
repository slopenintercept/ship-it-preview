// node --test .github/download-counts/count.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addReading, parseOurs, tally, summary } from './count.mjs';

// GitHub's release list for this repository as read on 2026-12-16, trimmed to the fields used.
// Later days in these tests move the Windows installer's total from that reading.
const releases = [
  { tag_name: 'v1.2.18', draft: false, assets: [
    { name: 'ShipItStudio-1.2.18-mac-arm64.dmg', download_count: 3 },
    { name: 'ShipItStudio-1.2.18-mac-arm64.zip', download_count: 2 },
    { name: 'ShipItStudio-1.2.18-Setup.exe', download_count: 5 },
  ] },
  { tag_name: 'v1.2.17', draft: false, assets: [
    { name: 'ShipItStudio-1.2.17-Setup.exe', download_count: 7 },
  ] },
];
const seed = readFileSync(new URL('./our-downloads.seed.csv', import.meta.url), 'utf8');
const day1 = addReading('', '2026-12-16', releases);
const setup = 'ShipItStudio-1.2.18-Setup.exe';
const withSetupAt = (n) => [{ tag_name: 'v1.2.18', draft: false, assets: [{ name: setup, download_count: n }] }];
const fileIn = (log, ours) => tally(log, parseOurs(ours).entries).files.find((f) => f.file === setup);
const header = 'date,version,file,how_many,who,note\n';

// Intent: the request to "keep a daily count log", with GitHub's raw totals unchanged.
test('logs each published file with the total GitHub gave', () => {
  assert.equal(day1, [
    'date_utc,tag,file,download_count',
    '2026-12-16,v1.2.18,ShipItStudio-1.2.18-mac-arm64.dmg,3',
    '2026-12-16,v1.2.18,ShipItStudio-1.2.18-mac-arm64.zip,2',
    '2026-12-16,v1.2.18,ShipItStudio-1.2.18-Setup.exe,5',
    '2026-12-16,v1.2.17,ShipItStudio-1.2.17-Setup.exe,7',
    '',
  ].join('\n'));
});

// Intent: one reading per day; a manual run must not rewrite the morning's number.
test('a second run on the same day keeps the first reading', () => {
  assert.equal(addReading(day1, '2026-12-16', withSetupAt(9)), day1);
});

// Intent: the repository is public, so an unpublished version must not appear in the log.
test('a draft release is not logged', () => {
  assert.equal(addReading(day1, '2026-12-17', [{ ...withSetupAt(1)[0], draft: true }]), day1);
});

// Intent: the request that the count not include our own downloads; the known starting list is 2 + 2 + 1.
test('the starting list takes five off the first reading and leaves the 1-byte check in', () => {
  const { files } = tally(day1, parseOurs(seed).entries);
  assert.deepEqual(
    Object.fromEntries(files.map((f) => [f.file, [f.total, f.ours, f.outside]])),
    {
      'ShipItStudio-1.2.18-mac-arm64.dmg': [3, 2, 1],
      'ShipItStudio-1.2.18-mac-arm64.zip': [2, 1, 1],
      'ShipItStudio-1.2.18-Setup.exe': [5, 2, 3],
      'ShipItStudio-1.2.17-Setup.exe': [7, 0, 7],
    },
  );
});

// Intent: the request to see how much is downloaded each day by people other than the owner.
test('a later day shows only that day\'s rise, less ours', () => {
  const log = addReading(day1, '2026-12-17', withSetupAt(9));
  const ours = seed + '2026-12-17,1.2.18,windows,1,owner\n';
  assert.deepEqual(fileIn(log, ours).days.get('2026-12-17'), { total: 9, rise: 4, ours: 1, outside: 3 });
});

// Intent: the outside number never goes below zero.
test('one of ours that GitHub has not counted yet waits instead of going negative', () => {
  let log = addReading(day1, '2026-12-17', withSetupAt(5));
  const ours = seed + '2026-12-17,1.2.18,windows,2,owner\n';
  assert.deepEqual(fileIn(log, ours).days.get('2026-12-17'), { total: 5, rise: 0, ours: 0, outside: 0 });
  assert.match(summary(log, ours), /2 listed but not subtracted/);
  log = addReading(log, '2026-12-18', withSetupAt(8));
  assert.deepEqual(fileIn(log, ours).days.get('2026-12-18'), { total: 8, rise: 3, ours: 2, outside: 1 });
});

// Intent: the outside number never goes below zero, including when a file is uploaded again.
test('a counter that restarted counts from zero again', () => {
  const log = addReading(day1, '2026-12-17', withSetupAt(1));
  const f = fileIn(log, seed);
  assert.deepEqual(f.days.get('2026-12-17'), { total: 1, rise: 1, ours: 0, outside: 1 });
  assert.equal(f.outside, 4);
});

// Intent: adding one of ours is a hand-made one-line edit, so a typo must be named, not silently dropped.
test('a line that cannot be read is named in the summary', () => {
  const text = summary(day1, header + '2026-12-16,1.2.18,windos,1,owner\n');
  assert.match(text, /Line 2 of our-downloads.csv could not be read/);
});

// Intent: the summary leads with daily downloads by other people per version, Windows and Mac;
// ours and GitHub's raw totals come after.
test('the summary leads with other people per day, version and system', () => {
  const log = addReading(day1, '2026-12-17', withSetupAt(9));
  const text = summary(log, seed);
  assert.match(text, /\*\*About 16 downloads by other people so far\*\*, as of Dec 17, 2026/);
  assert.match(text, /\| Dec 17, 2026 \| 1\.2\.18 \| 4 \| 0 \|/);
  assert.match(text, /\| Dec 16, 2026 \(everything before the log began\) \| 1\.2\.18 \| 3 \| 2 \|/);
  assert.match(text, /\| Dec 16, 2026 \(everything before the log began\) \| 1\.2\.17 \| 7 \| 0 \|/);
  assert.match(text, /\| 1\.2\.18 \| Windows installer \| 7 \| \+4 \| 2 \| 9 \| \+4 \|/);
  const at = (s) => text.indexOf(s);
  assert.ok(at('## Downloads by other people, each day') < at('## Each file'));
  assert.ok(at('## Each file') < at('## Our own downloads'));
});
