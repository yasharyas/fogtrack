// Downloads Satoshi (ITF Free Font License) from Fontshare at build time.
// The licence forbids redistributing it in this repo, so it is fetched, not committed.
// Fails closed: any problem removes the file and the site falls back to sans-serif.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const out = 'public/fonts/Satoshi-Variable.woff2';
const SHA256 = 'e739aff9b4d02c264341d6d4872edcda28e79373aeda936f659566a1cd3eb47f';
const ok = (buf) => createHash('sha256').update(buf).digest('hex') === SHA256;
const get = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${u}`);
  return r;
};
if (existsSync(out)) {
  if (ok(readFileSync(out))) process.exit(0);
  console.warn('WARNING: existing Satoshi file failed the SHA-256 check; removing it and refetching');
  rmSync(out);
}
try {
  const css = await (await get('https://api.fontshare.com/v2/css?f[]=satoshi@1,2&display=swap')).text();
  const url = 'https:' + css.match(/url\('(\/\/cdn\.fontshare\.com[^']+\.woff2)'\)/)[1];
  const buf = Buffer.from(await (await get(url)).arrayBuffer());
  if (!ok(buf)) throw new Error('SHA-256 mismatch, file rejected');
  mkdirSync('public/fonts', { recursive: true });
  writeFileSync(out, buf);
  console.log('Satoshi fetched and verified', buf.length, 'bytes');
} catch (e) {
  console.warn('WARNING: Satoshi NOT installed, falling back to sans-serif:', e.message);
}
