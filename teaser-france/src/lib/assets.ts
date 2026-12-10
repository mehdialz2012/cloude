import {staticFile} from 'remotion';

/**
 * Written by scripts/prepare-assets.mjs, which scans ./assets before every
 * render and mirrors what it finds into public/user-assets/.
 * Everything is optional: a missing entry means "use the procedural fallback".
 */
export type VideoInfo = {src: string; width: number; height: number; duration: number};
export type AssetManifest = {
  logo: string | null;
  card: string | null;
  hands: VideoInfo | null;
  shutter: VideoInfo | null;
  jewelry: VideoInfo[];
  music: string | null;
  mixAvailable: boolean;
};

export const EMPTY_MANIFEST: AssetManifest = {
  logo: null,
  card: null,
  hands: null,
  shutter: null,
  jewelry: [],
  music: null,
  mixAvailable: false,
};

export const loadManifest = async (): Promise<AssetManifest> => {
  try {
    const res = await fetch(staticFile('user-assets/manifest.json'));
    if (!res.ok) return EMPTY_MANIFEST;
    const m = (await res.json()) as Partial<AssetManifest>;
    return {...EMPTY_MANIFEST, ...m};
  } catch {
    return EMPTY_MANIFEST;
  }
};

/** Path inside public/ -> URL usable in the bundle. */
export const assetUrl = (p: string) => staticFile(p);
