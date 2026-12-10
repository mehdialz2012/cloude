import * as THREE from 'three';
import {staticFile} from 'remotion';
import {COLORS, TEXTS} from '../config';
import type {AssetManifest} from '../lib/assets';
import {FONT_STACK} from '../lib/fonts';

/** Business card, 85 × 55 mm (in cm). */
export const CARD_W = 8.5;
export const CARD_H = 5.5;
export const CARD_T = 0.035;

const W = 2048;
const H = Math.round((W * CARD_H) / CARD_W);

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });

/**
 * Draws the foil artwork (white = foil) onto `g`: the shop name in Vazirmatn
 * Light, a hairline rule and a small tracked Latin wordmark; or the real logo.
 */
const drawFoil = async (g: CanvasRenderingContext2D, assets: AssetManifest) => {
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  if (assets.logo) {
    const im = await loadImage(staticFile(assets.logo));
    const iw = im.naturalWidth || 1000;
    const ih = im.naturalHeight || 1000;
    const s = Math.min((W * 0.6) / iw, (H * 0.5) / ih);
    // Use the logo's alpha (or luminance) as foil mask
    const tmp = document.createElement('canvas');
    tmp.width = Math.round(iw * s);
    tmp.height = Math.round(ih * s);
    const tg = tmp.getContext('2d')!;
    tg.drawImage(im, 0, 0, tmp.width, tmp.height);
    const d = tg.getImageData(0, 0, tmp.width, tmp.height);
    let hasAlpha = false;
    for (let i = 3; i < d.data.length; i += 4) if (d.data[i] < 250) hasAlpha = true;
    for (let i = 0; i < d.data.length; i += 4) {
      const lum = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
      const a = hasAlpha ? d.data[i + 3] : 255 - lum; // dark logo on light bg -> foil
      d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
      d.data[i + 3] = a;
    }
    tg.putImageData(d, 0, 0);
    g.drawImage(tmp, (W - tmp.width) / 2, (H - tmp.height) / 2 - H * 0.04);
    g.fillRect(W / 2 - 170, H * 0.8, 340, 3);
    return;
  }
  await document.fonts.load(`300 200px Vazirmatn`);
  let size = 260;
  g.font = `300 ${size}px ${FONT_STACK}`;
  g.direction = 'rtl';
  const target = W * 0.7;
  const m = g.measureText(TEXTS.shopName).width;
  size = Math.round((size * target) / m);
  g.font = `300 ${size}px ${FONT_STACK}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(TEXTS.shopName, W / 2, H * 0.53);
  g.fillRect(W / 2 - 150, H * 0.64, 300, 3);
  if (TEXTS.cardWordmark) {
    g.direction = 'ltr';
    g.font = `300 58px ${FONT_STACK}`;
    (g as CanvasRenderingContext2D & {letterSpacing: string}).letterSpacing = '34px';
    g.fillText(TEXTS.cardWordmark, W / 2 + 17, H * 0.77);
  }
};

export type CardMaps = {color: THREE.Texture; orm: THREE.Texture; normal: THREE.Texture; foil: HTMLCanvasElement};

export const buildCardMaps = async (assets: AssetManifest): Promise<CardMaps> => {
  const foil = document.createElement('canvas');
  foil.width = W;
  foil.height = H;
  const fg = foil.getContext('2d')!;
  fg.fillStyle = '#000';
  fg.fillRect(0, 0, W, H);

  const color = document.createElement('canvas');
  color.width = W;
  color.height = H;
  const cg = color.getContext('2d')!;
  const orm = document.createElement('canvas');
  orm.width = W;
  orm.height = H;
  const og = orm.getContext('2d')!;

  let cardImg: ImageData | null = null;
  if (assets.card) {
    // Real card scan/photo: use it as the colour map, foil = warm, bright, saturated pixels
    const im = await loadImage(staticFile(assets.card));
    cg.drawImage(im, 0, 0, W, H);
    cardImg = cg.getImageData(0, 0, W, H);
    const fd = fg.getImageData(0, 0, W, H);
    for (let i = 0; i < cardImg.data.length; i += 4) {
      const r = cardImg.data[i] / 255;
      const g2 = cardImg.data[i + 1] / 255;
      const b = cardImg.data[i + 2] / 255;
      const mx = Math.max(r, g2, b);
      const mn = Math.min(r, g2, b);
      const sat = mx > 0 ? (mx - mn) / mx : 0;
      const goldish = r >= g2 && g2 >= b && sat > 0.25 && mx > 0.35 ? 255 : 0;
      fd.data[i] = fd.data[i + 1] = fd.data[i + 2] = goldish;
      fd.data[i + 3] = 255;
    }
    fg.putImageData(fd, 0, 0);
  } else {
    await drawFoil(fg, assets);
  }
  const mask = fg.getImageData(0, 0, W, H).data;

  // --- colour (sRGB) + roughness/metalness (G/B)
  const cd = cardImg ?? cg.createImageData(W, H);
  const od = og.createImageData(W, H);
  const gold = new THREE.Color(COLORS.goldPale).lerp(new THREE.Color(COLORS.goldMetal), 0.45);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < W * H; i++) {
    const f = mask[i * 4] / 255;
    const paper = 11 + rnd() * 5; // matte black, faint fibre noise
    if (!cardImg) {
      cd.data[i * 4] = paper + (gold.r * 255 - paper) * f;
      cd.data[i * 4 + 1] = paper * 0.96 + (gold.g * 255 - paper * 0.96) * f;
      cd.data[i * 4 + 2] = paper * 0.9 + (gold.b * 255 - paper * 0.9) * f;
      cd.data[i * 4 + 3] = 255;
    }
    od.data[i * 4] = 255;
    od.data[i * 4 + 1] = Math.round(255 * ((cardImg ? 0.6 : 0.86) * (1 - f) + 0.26 * f)); // roughness
    od.data[i * 4 + 2] = Math.round(255 * f); // metalness
    od.data[i * 4 + 3] = 255;
  }
  if (!cardImg) cg.putImageData(cd, 0, 0);
  og.putImageData(od, 0, 0);

  // --- normal map: foil stamping presses the letters slightly into the paper
  const blur = document.createElement('canvas');
  blur.width = W / 2;
  blur.height = H / 2;
  const bg = blur.getContext('2d')!;
  bg.filter = 'blur(2.2px)';
  bg.drawImage(foil, 0, 0, W / 2, H / 2);
  const hd = bg.getImageData(0, 0, W / 2, H / 2).data;
  const nc = document.createElement('canvas');
  nc.width = W / 2;
  nc.height = H / 2;
  const ng = nc.getContext('2d')!;
  const nd = ng.createImageData(W / 2, H / 2);
  const w2 = W / 2;
  const h2 = H / 2;
  const hgt = (x: number, y: number) => -hd[(Math.min(h2 - 1, Math.max(0, y)) * w2 + Math.min(w2 - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < h2; y++)
    for (let x = 0; x < w2; x++) {
      const dx = (hgt(x + 1, y) - hgt(x - 1, y)) * 2.2;
      const dy = (hgt(x, y + 1) - hgt(x, y - 1)) * 2.2;
      const l = Math.hypot(dx, dy, 1);
      const o = (y * w2 + x) * 4;
      nd.data[o] = (0.5 - dx / l / 2) * 255;
      nd.data[o + 1] = (0.5 + dy / l / 2) * 255;
      nd.data[o + 2] = (0.5 + 0.5 / l) * 255;
      nd.data[o + 3] = 255;
    }
  ng.putImageData(nd, 0, 0);

  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return {color: tex(color, true), orm: tex(orm, false), normal: tex(nc, false), foil};
};

export const buildCard = async (env: THREE.Texture, assets: AssetManifest) => {
  const maps = await buildCardMaps(assets);
  const top = new THREE.MeshPhysicalMaterial({
    map: maps.color,
    roughnessMap: maps.orm,
    metalnessMap: maps.orm,
    normalMap: maps.normal,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 1,
    metalness: 1,
    envMap: env,
    envMapIntensity: 1.0,
    sheen: 0.4,
    sheenColor: new THREE.Color(0.06, 0.055, 0.05),
    sheenRoughness: 0.6,
  });
  // Strip-light sweep: a narrow band in reflection space gliding across the card;
  // only the metallic foil really catches it.
  const sweep = {pos: {value: -1}, width: {value: 0.03}, intensity: {value: 0}};
  top.onBeforeCompile = (sh) => {
    sh.uniforms.uSweepPos = sweep.pos;
    sh.uniforms.uSweepW = sweep.width;
    sh.uniforms.uSweepI = sweep.intensity;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSweepPos, uSweepW, uSweepI;')
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 Rv = reflect(normalize(-vViewPosition), normal);
          vec3 Rw = (vec4(Rv, 0.0) * viewMatrix).xyz;
          float band = exp(-pow((Rw.x - uSweepPos)/uSweepW, 2.0)) * smoothstep(0.2, 0.6, Rw.y);
          outgoingLight += diffuseColor.rgb * band * uSweepI * metalnessFactor + vec3(0.01) * band * uSweepI * (1.0 - metalnessFactor);
        }
        #include <opaque_fragment>`,
      );
  };
  const edge = new THREE.MeshStandardMaterial({color: 0x121110, roughness: 0.9});
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const card = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H), [edge, edge, top, edge, edge, edge]);
  return {card, top, maps, sweep};
};
