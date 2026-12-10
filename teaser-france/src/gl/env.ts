import * as THREE from 'three';
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js';
import {staticFile} from 'remotion';

/**
 * Studio reflection environment for the gold: a dim CC0 studio HDRI
 * (Poly Haven, "studio_small_09") plus controllable soft boxes / strip lights,
 * baked into a PMREM. Dark surroundings + long strips = the classic
 * jewellery-photography look (crisp highlight lines on polished metal).
 */
export type Softbox = {
  pos: [number, number, number];
  size: [number, number];
  intensity: number;
  color?: THREE.ColorRepresentation;
};

let hdrPromise: Promise<THREE.DataTexture | null> | null = null;
const loadHdr = () => {
  if (!hdrPromise) {
    hdrPromise = new RGBELoader()
      .loadAsync(staticFile('hdri/studio_small_09_1k.hdr'))
      .then((t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        return t;
      })
      .catch(() => null);
  }
  return hdrPromise;
};

export const STUDIO_SOFTBOXES: Softbox[] = [
  {pos: [0, 9, 2], size: [9, 3.5], intensity: 3.2},
  {pos: [-8, 2, 3], size: [1.1, 12], intensity: 7},
  {pos: [8, 1.5, -2], size: [0.8, 12], intensity: 5.5},
  {pos: [3, 3, 9], size: [5, 1.2], intensity: 2.6},
  {pos: [0, -6, -6], size: [10, 2], intensity: 0.9, color: '#ffb35c'},
];

export const makeStudioEnv = async (
  gl: THREE.WebGLRenderer,
  opts: {hdrIntensity?: number; boxes?: Softbox[]; tint?: THREE.ColorRepresentation; blur?: number} = {},
): Promise<THREE.Texture> => {
  const scene = new THREE.Scene();
  const hdr = await loadHdr();
  const hdrIntensity = opts.hdrIntensity ?? 0.22;
  if (hdr && hdrIntensity > 0) {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(50, 64, 32),
      new THREE.MeshBasicMaterial({map: hdr, side: THREE.BackSide, color: new THREE.Color(1, 1, 1).multiplyScalar(hdrIntensity)}),
    );
    scene.add(sphere);
  } else {
    scene.background = new THREE.Color(0x020202);
  }
  const tint = new THREE.Color(opts.tint ?? '#fff3e0');
  for (const b of opts.boxes ?? STUDIO_SOFTBOXES) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(b.size[0], b.size[1]),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(b.color ?? tint).multiplyScalar(b.intensity),
        side: THREE.DoubleSide,
      }),
    );
    m.position.set(...b.pos);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const pm = new THREE.PMREMGenerator(gl);
  const rt = pm.fromScene(scene, opts.blur ?? 0.015, 0.1, 100);
  pm.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return rt.texture;
};

/** PBR gold. */
export const goldMaterial = (env: THREE.Texture | null, opts: {roughness?: number; color?: THREE.ColorRepresentation; envIntensity?: number} = {}) =>
  new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.color ?? '#F0C878'),
    metalness: 1.0,
    roughness: opts.roughness ?? 0.2,
    envMap: env,
    envMapIntensity: opts.envIntensity ?? 1,
  });
