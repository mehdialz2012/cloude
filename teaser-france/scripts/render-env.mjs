// Shared browser / GL selection for the Node render scripts (mirrors remotion.config.ts).
import fs from 'node:fs';

export const browserExecutable = () => {
  const c = [
    process.env.REMOTION_BROWSER,
    '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  ].filter(Boolean);
  return c.find((p) => fs.existsSync(p)) ?? null;
};

export const hasGpu = () =>
  fs.existsSync('/dev/nvidia0') || fs.existsSync('/dev/dri/renderD128') || process.platform === 'win32' || process.platform === 'darwin';

/** GPU -> 'angle' (hardware), no GPU -> 'swangle' (SwiftShader on CPU). Override with TEASER_GL. */
export const glRenderer = () => process.env.TEASER_GL || (hasGpu() ? 'angle' : 'swangle');
