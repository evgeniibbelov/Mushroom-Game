// Dev helper: films heron-preview.html. argv[2] = JSON list of steps: ["goto", query] | ["eval", js] | ["shot", name, js-before]
import { chromium } from '@playwright/test';
const out = '/private/tmp/claude-501/s/463101269492/scratchpad/shots/';
const steps = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
page.on('console', m => { if (m.type() === 'error' || m.text().startsWith('LOG')) console.log(m.type(), m.text()); });
page.on('pageerror', e => console.log('PAGEERR', e.message));
for (const [kind, a, b] of steps) {
  if (kind === 'goto') { await page.goto('http://localhost:5173/heron-preview.html?' + (a ?? process.env.Q ?? '')); await page.waitForFunction(() => window.done, null, { timeout: 60000 }); }
  else if (kind === 'eval') { const v = await page.evaluate(a); if (v !== undefined) console.log(JSON.stringify(v)); }
  else if (kind === 'shot') { if (b) await page.evaluate(b); await page.screenshot({ path: out + a + '.png' }); }
}
await browser.close();
