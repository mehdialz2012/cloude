/* Builds the Windows installer: dist/ZarAlizadeh-Setup-<version>.exe
   On Linux or macOS it points electron-builder at scripts/wine-shim instead of Wine. */
const { spawnSync } = require('child_process');
const path = require('path');
const root = path.join(__dirname, '..');
const env = { ...process.env };
if (process.platform !== 'win32') {
  env.ELECTRON_BUILDER_WINE_TOOLSET_DIR = path.join(__dirname, 'wine-shim');
  env.ZAR_DIST_DIR = path.join(root, 'dist');
}
const bin = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder');
const r = spawnSync(bin, ['--win', 'nsis', '--x64', '--publish', 'never'], { cwd: root, env, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status == null ? 1 : r.status);
