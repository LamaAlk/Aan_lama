// Opens the built site in a headless browser and saves the desk scene as out/raqim-desk.glb
// (plus a picture of the view and an outline of the scene), for building it again in Blender.
import { chromium } from 'playwright';
import { preview } from 'vite';
import fs from 'node:fs/promises';
const server = await preview({ preview: { host: '127.0.0.1', port: 4180, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('page error:', m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:4180/?export-scene', { timeout: 180000 });
  let last = -1, stable = 0;
  for (let i = 0; i < 120 && stable < 6; i++) {
    await page.waitForTimeout(2000);
    const n = await page.evaluate(() => (window.__raqimSceneReady ? window.__raqimSceneReady() : 0));
    console.log('visible meshes', n);
    if (n > 0 && n === last) stable++; else stable = 0;
    last = n;
  }
  await fs.mkdir('out', { recursive: true });
  const outline = await page.evaluate(() => window.__raqimSceneOutline());
  await fs.writeFile('out/outline.json', JSON.stringify(outline, null, 1));
  const b64 = await page.evaluate(() => window.__raqimSceneGlbBase64(), null, { timeout: 0 });
  await fs.writeFile('out/raqim-desk.glb', Buffer.from(b64, 'base64'));
  console.log('glb bytes', Buffer.from(b64, 'base64').length);
  // a picture of the view, if the software renderer manages one in time
  await page.screenshot({ path: 'out/view.png', timeout: 120000 }).catch((e) => console.log('no picture:', String(e).slice(0, 80)));
} finally {
  await browser?.close();
  server.httpServer.close();
}
