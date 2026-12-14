import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const manifestPath = path.join(distDir, 'manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.error('Missing dist/manifest.json — run `npm run build` first.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const errors = [];

if (manifest.manifest_version !== 3) {
  errors.push(`Expected manifest_version 3, got ${manifest.manifest_version}`);
}

if (manifest.version !== pkg.version) {
  errors.push(`Version mismatch: manifest.json (${manifest.version}) !== package.json (${pkg.version})`);
}

const allowedPermissions = new Set([
  'sidePanel',
  'tabCapture',
  'activeTab',
  'downloads',
  'storage',
]);

for (const perm of manifest.permissions || []) {
  if (!allowedPermissions.has(perm)) {
    errors.push(`Unexpected permission in manifest.json: "${perm}"`);
  }
}

if (manifest.host_permissions && manifest.host_permissions.length > 0) {
  errors.push(`Unexpected host_permissions: ${JSON.stringify(manifest.host_permissions)}`);
}

const csp = manifest.content_security_policy?.extension_pages || '';
if (!csp.includes("script-src 'self'")) {
  errors.push(`Missing strict script-src 'self' in CSP: "${csp}"`);
}
if (/https?:\/\//i.test(csp) || csp.includes('unsafe-eval') || csp.includes('unsafe-inline')) {
  errors.push(`Unsafe directive in CSP: "${csp}"`);
}

// Verify key files referenced by manifest exist in dist/
const requiredFiles = [
  manifest.side_panel?.default_path,
  manifest.background?.service_worker,
  ...Object.values(manifest.icons || {}),
  'lame.all.js',
  'processors/RecorderProcessor.js',
  'processors/NoiseGateProcessor.js',
].filter(Boolean);

for (const rel of requiredFiles) {
  const full = path.join(distDir, rel);
  if (!fs.existsSync(full)) {
    errors.push(`Missing built extension asset: dist/${rel}`);
  }
}

if (errors.length > 0) {
  console.error('Extension manifest verification failed:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`Manifest verification passed (v${manifest.version}, ${manifest.permissions.length} permissions, ${requiredFiles.length} assets verified).`);
