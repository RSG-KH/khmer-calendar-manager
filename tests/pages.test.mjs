import { navigate, openSection } from './ui-helpers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { servePages } from './static-server.mjs';
import { catalog } from './fixtures.ts';
import { buildExport } from '../server/store.ts';

async function importDraft(page, data) {
  await navigate(page, 'Calendar');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByLabel('Import content', { exact: true }).fill(JSON.stringify(data));
  await page.getByRole('button', { name: 'Review import', exact: true }).click();
  const review = page.getByRole('checkbox', { name: /I reviewed the replacements/ });
  if (await review.count()) await review.check();
  await page.getByRole('button', { name: 'Apply import', exact: true }).click();
  await navigate(page, 'Review & save');
  await page.getByLabel('Change note', { exact: true }).fill('Synthetic Pages verification');
}
async function downloadBytes(page, name) {
  if (['Download manifest', 'Download data JSON'].includes(name)) await navigate(page, 'Export');
  else { await navigate(page, 'Review & save'); await openSection(page, 'Workspace backups'); }
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]);
  return readFile(await file.path());
}
async function downloadJson(page, name) {
  return JSON.parse((await downloadBytes(page, name)).toString('utf8'));
}
async function chooseBackup(page, data) {
  await navigate(page, 'Review & save');
  await openSection(page, 'Workspace backups');
  await page.getByLabel('Open workspace backup', { exact: true }).setInputFiles({ name: 'workspace.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
}

test('Pages preserves browser saves, concurrent edits, backup history and immutable exports', { timeout: 90000 }, async () => {
  const app = await servePages();
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN, headless: true } : { channel: 'chrome', headless: true });
  const context = await browser.newContext(), left = await context.newPage(), right = await context.newPage();
  const errors = [];
  for (const page of [left, right]) {
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(String(error)));
  }
  try {
    await Promise.all([left.goto(app.url), right.goto(app.url)]);
    await Promise.all([left, right].map(page => page.getByText('Saved · revision 0', { exact: true }).waitFor()));
    assert.equal(await left.locator('.brand-mark').evaluate(async image => { await image.decode(); return image.naturalWidth === 512; }), true);
    const record = await (await context.request.get(app.url + 'engine-release.json')).json();
    const installed = JSON.parse(await readFile('node_modules/khmer-calendar-engine/package.json', 'utf8'));
    assert.equal(record.version, installed.version);
    await Promise.all([importDraft(left, catalog()), importDraft(right, catalog())]);
    await Promise.all([left, right].map(page => page.getByRole('button', { name: 'Save changes', exact: true }).click()));
    await Promise.race([left, right].map(page => page.getByText('Saved · revision 1', { exact: true }).waitFor()));
    const winner = await left.getByText('Saved · revision 1', { exact: true }).count() ? left : right;
    const stale = winner === left ? right : left;
    await stale.getByRole('alert').filter({ hasText: 'changed in another tab' }).waitFor();
    await openSection(stale, 'Draft & recovery tools');
    await stale.getByRole('button', { name: 'Discard draft', exact: true }).click();
    await stale.getByRole('button', { name: 'Reload saved workspace', exact: true }).click();
    await stale.getByText('Saved · revision 1', { exact: true }).waitFor();

    await navigate(winner, 'Export');
    await winner.getByRole('button', { name: 'Prepare export', exact: true }).click();
    const manifest = await downloadJson(winner, 'Download manifest');
    assert.deepEqual(manifest, buildExport(catalog()).manifest, 'Browser and local server export identical content and manifests');
    await navigate(winner, 'Review & save');
    await openSection(winner, 'Workspace backups');
    const backup = await downloadJson(winner, 'Download workspace');
    assert.equal(backup.workspace.revision, 1);
    assert.deepEqual(backup.exports, [manifest]);

    const changed = catalog(); changed.events[0].names.en = 'Changed synthetic name';
    await importDraft(winner, changed);
    await winner.getByRole('button', { name: 'Save changes', exact: true }).click();
    await winner.getByText('Saved · revision 2', { exact: true }).waitFor();
    await navigate(winner, 'Export');
    await winner.getByRole('button', { name: 'Prepare export', exact: true }).click();
    await winner.getByRole('alert').filter({ hasText: 'already exported' }).waitFor();

    await chooseBackup(winner, { ...backup, workspace: { ...backup.workspace, revision: -1 } });
    await winner.getByRole('alert').filter({ hasText: 'Invalid workspace' }).waitFor();
    assert.equal(await winner.getByText('Saved · revision 2', { exact: true }).count(), 1);
    await chooseBackup(winner, backup);
    await winner.getByRole('heading', { name: 'Review workspace restoration' }).waitFor();
    assert.equal(await winner.getByRole('button', { name: 'Restore workspace', exact: true }).isDisabled(), true);
    await winner.getByRole('checkbox', { name: /I reviewed this backup/ }).check();
    await winner.getByRole('button', { name: 'Restore workspace', exact: true }).click();
    await winner.getByText('Saved · revision 1', { exact: true }).waitFor();
    await winner.getByLabel('Previous saved revision', { exact: true }).selectOption({ label: 'Revision 2 · Synthetic Pages verification' });
    assert.equal((await downloadJson(winner, 'Download previous revision')).workspace.data.events[0].names.en, changed.events[0].names.en);
    await winner.reload();
    await winner.getByText('Saved · revision 1', { exact: true }).waitFor();

    const fresh = await browser.newContext(), restored = await fresh.newPage();
    await restored.goto(app.url);
    await restored.getByText('Saved · revision 0', { exact: true }).waitFor();
    await navigate(restored, 'Review & save');
    await chooseBackup(restored, backup);
    await restored.getByRole('checkbox', { name: /I reviewed this backup/ }).check();
    await restored.getByRole('button', { name: 'Restore workspace', exact: true }).click();
    await restored.getByText('Saved · revision 1', { exact: true }).waitFor();
    await navigate(restored, 'Export');
    await restored.getByRole('button', { name: 'Prepare export', exact: true }).click();
    assert.deepEqual(await downloadJson(restored, 'Download manifest'), manifest);

    const conflicting = structuredClone(backup); conflicting.exports[0].sha256 = '0'.repeat(64);
    await chooseBackup(restored, conflicting);
    await restored.getByRole('checkbox', { name: /I reviewed this backup/ }).check();
    await restored.getByRole('button', { name: 'Restore workspace', exact: true }).click();
    await restored.getByRole('alert').filter({ hasText: 'conflicts with previously exported version' }).waitFor();
    assert.deepEqual((await downloadJson(restored, 'Download workspace')).exports, [manifest]);
    await mkdir('build/verification', { recursive: true });
    await restored.screenshot({ path: 'build/verification/pages-workspace.png', fullPage: true });
    await restored.setViewportSize({ width: 390, height: 844 });
    assert.equal(await restored.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await restored.screenshot({ path: 'build/verification/pages-workspace-mobile.png', fullPage: true });
    assert.deepEqual(errors, []);
    await fresh.close();
  } finally { await browser.close(); await app.close(); }
});

test('Pages restores a frozen 0.5.2 backup and re-exports its original catalog and manifest', { timeout: 30000 }, async () => {
  const release = await readFile(new URL('../data/exports/khmer-calendar-data-0.5.2.json', import.meta.url));
  const manifest = {
    schemaVersion: 3, dataVersion: '0.5.2', engineVersion: '0.6.0', file: 'khmer-calendar-data-0.5.2.json',
    sha256: '7fd450efe148be7a9ba9535638b82f1eb99ca3aa6d3e1f0e1a1d1f0aeb35b32d', bytes: 231415,
  };
  const backup = {
    format: 'khmer-calendar-manager', schemaVersion: 1, exports: [manifest],
    workspace: {
      revision: 1, data: JSON.parse(release.toString('utf8')),
      history: [{ revision: 1, at: '2026-12-03T00:00:00.000Z', note: 'Saved the 0.5.2 catalog', changes: [] }],
    },
  };
  const app = await servePages();
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN, headless: true } : { channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(app.url);
    await page.getByText('Saved · revision 0', { exact: true }).waitFor();
    await chooseBackup(page, backup);
    await page.getByRole('checkbox', { name: /I reviewed this backup/ }).check();
    await page.getByRole('button', { name: 'Restore workspace', exact: true }).click();
    await page.getByText('Saved · revision 1', { exact: true }).waitFor();
    await page.reload();
    await page.getByText('Saved · revision 1', { exact: true }).waitFor();
    const restored = await downloadJson(page, 'Download workspace');
    assert.equal(restored.workspace.data.schemaVersion, 3);
    assert.deepEqual(restored, backup);

    await navigate(page, 'Export');
    await page.getByRole('button', { name: 'Prepare export', exact: true }).click();
    assert.deepEqual(await downloadJson(page, 'Download manifest'), manifest);
    assert.deepEqual(await downloadBytes(page, 'Download data JSON'), release);
  } finally { await browser.close(); await app.close(); }
});

test('Pages reports unavailable browser storage without claiming a save', { timeout: 30000 }, async () => {
  const app = await servePages();
  const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN, headless: true } : { channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get() { throw new Error('Browser storage is unavailable'); } }));
    await page.goto(app.url);
    await page.getByRole('alert').filter({ hasText: 'Browser storage is unavailable' }).waitFor();
    await page.getByRole('heading', { name: 'Workspace unavailable' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Import', exact: true }).count(), 0);
  } finally { await browser.close(); await app.close(); }
});
