import {Config} from '@remotion/cli/config';
import {existsSync} from 'node:fs';

// --- Browser -------------------------------------------------------------
// Use a locally installed Chrome Headless Shell when one is known, otherwise
// Remotion downloads its own. Override with REMOTION_BROWSER=/path/to/chrome.
const candidates = [
  process.env.REMOTION_BROWSER,
  '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
].filter(Boolean) as string[];
const browser = candidates.find((p) => existsSync(p));
if (browser) Config.setBrowserExecutable(browser);

// --- WebGL backend --------------------------------------------------------
// GPU present (NVIDIA / DRI device) -> hardware ANGLE; otherwise SwiftShader
// through ANGLE ("swangle"), which renders WebGL on the CPU, fully headless.
// Force one with TEASER_GL=angle|egl|vulkan|swangle.
const hasGpu =
  existsSync('/dev/nvidia0') || existsSync('/dev/dri/renderD128') || process.platform === 'win32' || process.platform === 'darwin';
const gl = (process.env.TEASER_GL as 'angle' | 'swangle' | 'egl' | 'vulkan' | undefined) ?? (hasGpu ? 'angle' : 'swangle');
Config.setChromiumOpenGlRenderer(gl);

Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setPixelFormat('yuv420p');
Config.setCodec('h264');
Config.setCrf(14);
Config.setDelayRenderTimeoutInMilliseconds(600000);
Config.setOverwriteOutput(true);
