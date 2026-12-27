import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const preview = new URL('https://walbox.teasted.com/preview/');
const site = fileURLToPath(new URL('../site/', import.meta.url));
const visited = new Set([preview.href]);
const pending = [preview];

function dependencies(url, content) {
  if (url.pathname.endsWith('/')) {
    return [...content.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)].map(([, path]) => path);
  }
  if (url.pathname.endsWith('.css')) {
    return [...content.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)].map(([, path]) => path);
  }
  if (url.pathname.endsWith('.js')) {
    return [...content.matchAll(/["']((?:\/preview\/assets\/|assets\/|\.\/)[\w.-]+\.(?:js|css|woff2?|png|webp|jpe?g|gif|svg|avif|mp4|webm))["']/g)]
      .map(([, path]) => path.startsWith('assets/') ? new URL(path, preview).href : path);
  }
  return [];
}

async function download(url) {
  const response = await fetch(url, { redirect: 'error' });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);

  const file = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
  const destination = join(site, file);
  const bytes = Buffer.from(await response.arrayBuffer());
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  console.log(file);

  for (const reference of dependencies(url, bytes.toString('utf8'))) {
    const asset = new URL(reference, url);
    if (asset.origin !== preview.origin || !asset.pathname.startsWith(preview.pathname) || visited.has(asset.href)) continue;
    visited.add(asset.href);
    pending.push(asset);
  }
}

while (pending.length) {
  await Promise.all(pending.splice(0, 4).map(download));
}

console.log(`Saved ${visited.size} preview files.`);
