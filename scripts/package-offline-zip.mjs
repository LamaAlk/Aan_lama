import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const ROOT = process.cwd();
const DIST_HTML = path.resolve(ROOT, 'dist', 'index.html');
const OUT_ZIP = path.resolve(ROOT, 'dist', 'lama-planner-offline.zip');

if (!fs.existsSync(DIST_HTML)) {
  console.error('Missing dist/index.html. Run `npm run build` first.');
  process.exit(1);
}

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.cache',
  '.vite',
]);

const EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
]);

function addDirectoryToZip(zipFolder, absDir) {
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const childFolder = zipFolder.folder(entry.name);
      addDirectoryToZip(childFolder, path.join(absDir, entry.name));
    } else if (entry.isFile()) {
      if (EXCLUDED_FILES.has(entry.name)) continue;
      const fullPath = path.join(absDir, entry.name);
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
    }
  }
}

async function main() {
  const zip = new JSZip();

  // 1. Self-contained offline HTML right at the root of the ZIP
  const htmlBuffer = fs.readFileSync(DIST_HTML);
  zip.file('index.html', htmlBuffer);

  // 2. Bilingual quick-start guide
  const readme = [
    'Lama Planner | لمى بلانير — Offline Package',
    '===========================================',
    '',
    '1) Quick Offline Launch (التشغيل المباشر بدون إنترنت):',
    '   - Extract this ZIP archive and double-click `index.html` to open it in any modern browser.',
    '   - All styles, JavaScript dependencies (React, Three.js, Babylon.js, Tailwind CSS, icons),',
    '     and Arabic/Latin WOFF2 fonts are embedded directly inside `index.html`.',
    '   - Your data is automatically saved locally in the browser.',
    '',
    '2) Full Source Project (ملفات المشروع الكاملة):',
    '   - Located inside the `project-source/` folder with all source code, local WOFF2 fonts,',
    '     and build configuration (`package.json`, `vite.config.ts`).',
    '   - To rebuild locally: `cd project-source && npm install && npm run package:offline`.',
    '',
  ].join('\n');
  zip.file('README.txt', readme);

  // 3. Complete project source + local assets (fonts, configs, source code)
  const srcFolder = zip.folder('project-source');
  const rootFiles = [
    'index.html',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'vite.config.ts',
    'server.ts',
    'metadata.json',
    '.env.example',
    'firestore.rules',
    'firebase-blueprint.json',
    'firebase-applet-config.json',
  ];
  for (const rf of rootFiles) {
    const abs = path.resolve(ROOT, rf);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      srcFolder.file(rf, fs.readFileSync(abs));
    }
  }

  for (const dirName of ['src', 'scripts']) {
    const absDir = path.resolve(ROOT, dirName);
    if (fs.existsSync(absDir) && fs.statSync(absDir).isDirectory()) {
      addDirectoryToZip(srcFolder.folder(dirName), absDir);
    }
  }

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  fs.writeFileSync(OUT_ZIP, zipBuffer);
  const htmlMb = (htmlBuffer.length / (1024 * 1024)).toFixed(2);
  const zipMb = (zipBuffer.length / (1024 * 1024)).toFixed(2);
  console.log(`Packaged ${OUT_ZIP} (${zipMb} MB ZIP, containing ${htmlMb} MB self-contained index.html + project-source/)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
