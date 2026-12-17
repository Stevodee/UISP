// Runs conformance/psv/harness.html in headless Chromium and prints results.
// Usage: node run.mjs   (from conformance/psv, after npm install)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const PORT = 8123;

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', repoRoot], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

let exitCode = 1;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  await page.goto(`http://127.0.0.1:${PORT}/conformance/psv/harness.html`);
  await page.waitForFunction(() => window.__report, null, { timeout: 180000 });
  const report = await page.evaluate(() => window.__report);

  if (report.fatal) {
    console.error('Harness failed to run:', report.fatal);
  } else {
    let failed = 0;
    const print = (results) => {
      for (const r of results) {
        if (r.status === 'fail') failed += 1;
        console.log(`  ${r.status.padEnd(8)} ${r.name}${r.message ? ` (${r.message})` : ''}`);
      }
    };
    for (const t of report.themes) {
      console.log(`\nTheme: ${t.themeId}`);
      print(t.results);
    }
    console.log('\nCross-theme');
    print(report.crossTheme);
    mkdirSync(join(here, '..', 'reports'), { recursive: true });
    writeFileSync(join(here, '..', 'reports', 'psv.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('\nReport written to conformance/reports/psv.json');
    exitCode = failed ? 1 : 0;
  }
} finally {
  await browser.close();
  server.kill();
}
process.exitCode = exitCode;
