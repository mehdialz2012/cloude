import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {COLORS, LOOK} from '../config';
import {goldMaterial, makeStudioEnv, STUDIO_SOFTBOXES} from '../gl/env';
import {stoneMaterial, woodMaterial} from '../gl/materials';
import {FONT_STACK} from '../lib/fonts';

/** Units: centimetres. Floor at y = 0, bench-pin top at y = 90. */
export const PIN_TOP = 90;
export const BANGLE_R = 3.2; // ring radius (inner Ø ≈ 6.2 cm)
export const BANGLE_TUBE = 0.12; // 2.4 mm wire: a slim bangle

export const bangleGeometry = () => new THREE.TorusGeometry(BANGLE_R, BANGLE_TUBE, 40, 420);

/** Bangle pose in scene 4: standing in the V-slot of the bench pin. */
export const BANGLE_REST = {
  center: new THREE.Vector3(0, PIN_TOP + BANGLE_R - 0.55, -1.6),
  rotY: 1.1,
};

const benchPinGeometry = () => {
  const s = new THREE.Shape();
  s.moveTo(-2.5, 14);
  s.lineTo(-2.5, 0);
  s.lineTo(-0.95, 0);
  s.lineTo(0, 3.7);
  s.lineTo(0.95, 0);
  s.lineTo(2.5, 0);
  s.lineTo(2.5, 14);
  s.lineTo(-2.5, 14);
  const g = new THREE.ExtrudeGeometry(s, {depth: 2.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 4});
  g.rotateX(-Math.PI / 2);
  g.translate(0, PIN_TOP - 2.2 - 0.08, 0);
  return g;
};

/** Old wall clock face, drawn with canvas (Persian numerals), seen only in soft focus. */
const clockTexture = async () => {
  await document.fonts.load(`300 120px Vazirmatn`);
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  const R = S / 2;
  const grad = g.createRadialGradient(R, R * 0.9, R * 0.1, R, R, R);
  grad.addColorStop(0, '#d9ccb0');
  grad.addColorStop(0.75, '#b8a684');
  grad.addColorStop(1, '#6f5f45');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(R, R, R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#3a2f22';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const big = i % 5 === 0;
    g.lineWidth = big ? 10 : 4;
    g.beginPath();
    g.moveTo(R + Math.sin(a) * R * 0.86, R - Math.cos(a) * R * 0.86);
    g.lineTo(R + Math.sin(a) * R * (big ? 0.74 : 0.8), R - Math.cos(a) * R * (big ? 0.74 : 0.8));
    g.stroke();
  }
  g.fillStyle = '#2e251b';
  g.font = `300 120px ${FONT_STACK}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const nums = ['۱۲', '۳', '۶', '۹'];
  nums.forEach((n, i) => {
    const a = (i / 4) * Math.PI * 2;
    g.fillText(n, R + Math.sin(a) * R * 0.58, R - Math.cos(a) * R * 0.58);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

export type Workshop = {
  scene: THREE.Scene;
  env: THREE.Texture;
  bangle: THREE.Mesh;
  bangleMat: THREE.MeshPhysicalMaterial;
  pin: THREE.Mesh;
  file: THREE.Mesh;
  clock: {group: THREE.Group; hour: THREE.Mesh; minute: THREE.Mesh; second: THREE.Mesh};
  key: THREE.SpotLight;
  rim: THREE.SpotLight;
  contact: THREE.Vector3;
  fileDir: THREE.Vector3;
  floor: THREE.Mesh;
  bokeh: THREE.Mesh[];
};

export const buildWorkshop = async (gl: THREE.WebGLRenderer): Promise<Workshop> => {
  RectAreaLightUniformsLib.init();
  // Studio boxes + a broad soft panel up-and-behind the card (its mirror
  // direction from the scene-5 camera), so the gold foil always reads.
  const env = await makeStudioEnv(gl, {
    hdrIntensity: 0.18,
    boxes: [...STUDIO_SOFTBOXES, {pos: [0, 7.5, -6.5], size: [16, 7], intensity: 1.5, color: '#fff0d8'}],
  });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);

  // Bench pin + bench
  const wood = woodMaterial(env);
  const pin = new THREE.Mesh(benchPinGeometry(), wood);
  scene.add(pin);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(120, 4, 60), wood);
  bench.position.set(0, PIN_TOP - 2.2, -44);
  scene.add(bench);

  // Floor (dark stone)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), stoneMaterial(env));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // The slim bangle
  const bangleMat = goldMaterial(env, {roughness: LOOK.gold.roughness, color: COLORS.goldMetal});
  const bangle = new THREE.Mesh(bangleGeometry(), bangleMat);
  bangle.position.copy(BANGLE_REST.center);
  bangle.rotation.set(0, BANGLE_REST.rotY, 0);
  scene.add(bangle);
  bangle.updateMatrixWorld(true);
  const th = Math.PI + 0.62;
  const contact = new THREE.Vector3(Math.cos(th) * (BANGLE_R + BANGLE_TUBE), Math.sin(th) * (BANGLE_R + BANGLE_TUBE), 0).applyMatrix4(bangle.matrixWorld);

  // Needle file (dark steel), reaching towards the camera, out of focus
  const fileDir = new THREE.Vector3(0.62, -0.12, 0.78).normalize();
  // tapered needle file: ~4 mm wide at the handle end, ~1 mm at the tip
  const fileGeo = new THREE.BoxGeometry(0.42, 0.14, 22, 1, 1, 20);
  const fp = fileGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const z = fp.getZ(i);
    const taper = 0.3 + 0.7 * ((z + 11) / 22);
    fp.setX(i, fp.getX(i) * taper);
    fp.setY(i, fp.getY(i) * taper);
  }
  fileGeo.computeVertexNormals();
  const file = new THREE.Mesh(
    fileGeo,
    new THREE.MeshPhysicalMaterial({color: 0x1a1a1c, metalness: 0.9, roughness: 0.45, envMap: env, envMapIntensity: 0.6}),
  );
  scene.add(file);

  // Old clock, far behind on the left, soft focus
  const clockGroup = new THREE.Group();
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(13, 96),
    new THREE.MeshStandardMaterial({map: await clockTexture(), roughness: 0.8, color: 0xffffff}),
  );
  clockGroup.add(face);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(13.4, 0.9, 24, 120), new THREE.MeshPhysicalMaterial({color: '#8a6a3a', metalness: 1, roughness: 0.35, envMap: env, envMapIntensity: 0.5}));
  clockGroup.add(bezel);
  const handMat = new THREE.MeshStandardMaterial({color: 0x15110c, roughness: 0.6});
  const mkHand = (len: number, w: number, z: number) => {
    const g = new THREE.PlaneGeometry(w, len);
    g.translate(0, len / 2 - len * 0.12, 0);
    const m = new THREE.Mesh(g, handMat);
    m.position.z = z;
    clockGroup.add(m);
    return m;
  };
  const hour = mkHand(7, 0.9, 0.1);
  const minute = mkHand(10.5, 0.6, 0.15);
  const second = mkHand(11.5, 0.22, 0.2);
  clockGroup.position.set(-15, PIN_TOP + 15, -62);
  clockGroup.rotation.y = 0.25;
  scene.add(clockGroup);

  // Lights
  const key = new THREE.SpotLight(0xffe2b8, 9, 0, 0.2, 0.75, 0);
  key.position.set(-12, PIN_TOP + 38, 6);
  key.target.position.copy(BANGLE_REST.center).add(new THREE.Vector3(0, -1.5, 0));
  scene.add(key, key.target);
  const rim = new THREE.SpotLight(0xffd7a0, 3.2, 0, 0.35, 1, 0);
  rim.position.set(20, PIN_TOP + 16, -30);
  rim.target.position.copy(BANGLE_REST.center);
  scene.add(rim, rim.target);
  const clockLight = new THREE.SpotLight(0xffc890, 0.55, 0, 0.5, 1, 0);
  clockLight.position.set(5, PIN_TOP + 30, -30);
  clockLight.target.position.copy(clockGroup.position);
  scene.add(clockLight, clockLight.target);

  // A few far practical lights for soft bokeh
  const bokeh: THREE.Mesh[] = [];
  for (const [x, y, z, s] of [
    [26, PIN_TOP + 22, -110, 1.6],
    [38, PIN_TOP + 8, -120, 1.1],
    [-40, PIN_TOP + 28, -130, 1.3],
  ]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 12), new THREE.MeshBasicMaterial({color: new THREE.Color('#ffb060').multiplyScalar(0.9)}));
    b.position.set(x, y, z);
    scene.add(b);
    bokeh.push(b);
  }

  return {scene, env, rim, bangle, bangleMat, pin, file, clock: {group: clockGroup, hour, minute, second}, key, contact, fileDir, floor, bokeh};
};

/** Clock hands for absolute time t (seconds hand ticks on every whole second). */
export const setClock = (w: Workshop, t: number) => {
  const tick = Math.floor(t);
  const f = t - tick;
  // tiny overshoot-and-settle on each tick
  const settle = f < 0.12 ? Math.sin((f / 0.12) * Math.PI) * 0.12 * Math.exp(-f * 20) : 0;
  const sec = tick + settle;
  w.clock.second.rotation.z = -((sec % 60) / 60) * Math.PI * 2 - 0.6;
  w.clock.minute.rotation.z = -((47 + t / 60) / 60) * Math.PI * 2;
  w.clock.hour.rotation.z = -((10 + 47 / 60) / 12) * Math.PI * 2;
};
