/*
 * Writes the update feed the installed app asks for on every launch.
 * It points at the release assets this build just produced.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] || 'out';
const conf = JSON.parse(readFileSync('desktop/src-tauri/tauri.conf.json', 'utf8'));
const files = readdirSync(outDir);

const msi = files.find((f) => f.toLowerCase().endsWith('.msi'));
if (!msi) {
  console.error('no msi in ' + outDir);
  process.exit(1);
}
const sigName = files.find((f) => f === msi + '.sig' || f === msi.replace(/\.msi$/i, '.sig'));
if (!sigName) {
  console.error('no signature next to ' + msi + ' (was TAURI_SIGNING_PRIVATE_KEY set?)');
  process.exit(1);
}

const repo = process.env.GITHUB_REPOSITORY || 'engmostfa25-maker/sastatwer';
const tag = process.env.GITHUB_REF_NAME || 'desktop-v' + conf.version;
const url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + encodeURIComponent(msi);

const feed = {
  version: conf.version,
  notes: 'Tatweer SAS desktop ' + conf.version,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature: readFileSync(join(outDir, sigName), 'utf8').trim(),
      url
    }
  }
};
writeFileSync('latest.json', JSON.stringify(feed, null, 2) + '\n');
console.log('latest.json -> ' + url);
