import React, {useCallback} from 'react';
import * as THREE from 'three';
import {CUES, FOOTAGE, SCENES} from '../config';
import {GradedVideo} from '../footage/GradedVideo';
import {GlintPoints} from '../gl/glints';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {Post} from '../gl/post';
import {makeSparks, Sparks, type SparkDef} from '../gl/sparks';
import {easeInOutSine, mulberry32} from '../lib/anim';
import {absT, perspective, type SceneProps} from './common';
import {buildWorkshop, setClock, type Workshop} from './workshop';

/** Scene-4 camera (k = 0..1 over the scene); scene 5 starts from k = 1. */
export const s4Camera = (cam: THREE.PerspectiveCamera, c: THREE.Vector3, k: number, target?: THREE.Vector3) => {
  cam.position.set(c.x + 7.5 - 3.0 * k, c.y + 7.6 - 1.2 * k, c.z + 27 - 4.0 * k);
  const tg = new THREE.Vector3(c.x + 1.7, c.y + 0.3 - 0.2 * k, c.z - 1.6);
  if (target) target.copy(tg);
  cam.lookAt(tg);
};

/** File offset along its axis at time t (forward stroke into the work, slow lifted return). */
export const fileOffset = (t: number) => {
  let off = 1.4;
  for (const s of CUES.fileStrokes) {
    const p = (t - s) / CUES.fileStrokeLen;
    if (p >= 0 && p <= 1) return 1.4 - 2.8 * easeInOutSine(p);
    const r = (t - s - CUES.fileStrokeLen) / (1 - CUES.fileStrokeLen);
    if (r >= 0 && r <= 1) off = -1.4 + 2.8 * easeInOutSine(r);
  }
  return off;
};

export const placeFile = (w: Workshop, t: number) => {
  const off = fileOffset(t);
  const center = w.contact.clone().addScaledVector(w.fileDir, 11 + off).add(new THREE.Vector3(0, 0.1, 0));
  w.file.position.copy(center);
  w.file.lookAt(center.clone().sub(w.fileDir));
};

/** Filing debris: micro sparks + falling gold filings, one burst per stroke. */
export const filingDefs = (w: Workshop) => {
  const sparks: SparkDef[] = [];
  const filings: {born: number; p0: THREE.Vector3; v: THREE.Vector3; seed: number}[] = [];
  CUES.fileStrokes.forEach((s, k) => {
    sparks.push(
      ...makeSparks(100 + k, 14, (r) => ({
        born: s + 0.05 + r() * CUES.fileStrokeLen * 0.8,
        life: 0.12 + r() * 0.25,
        p0: w.contact.clone().add(new THREE.Vector3(0.15, 0.1, 0.35)),
        v0: new THREE.Vector3(-0.5 - r() * 1.2, 0.2 + r() * 1.6, (r() - 0.3) * 1.5).multiplyScalar(14),
        size: 0.9 + r() * 1.0,
        heat: 1.0,
      })),
    );
    const rnd = mulberry32(300 + k);
    for (let i = 0; i < 26; i++)
      filings.push({
        born: s + 0.05 + rnd() * CUES.fileStrokeLen,
        p0: w.contact.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.4)),
        v: new THREE.Vector3((rnd() - 0.5) * 1.2, 0.3 + rnd() * 0.6, (rnd() - 0.2) * 1.5),
        seed: rnd(),
      });
  });
  return {sparks, filings};
};

export const drawFilings = (
  pts: GlintPoints,
  list: ReturnType<typeof filingDefs>['filings'],
  t: number,
  opt: {slow: number; floorY: number},
) => {
  for (const f of list) {
    const a = (t - f.born) * opt.slow;
    if (a < 0) continue;
    const y = f.p0.y + f.v.y * a - 0.5 * 98 * a * a * 0.25;
    if (y < opt.floorY) continue;
    const x = f.p0.x + f.v.x * a;
    const z = f.p0.z + f.v.z * a;
    const tw = Math.pow(Math.max(0, Math.sin(t * (9 + f.seed * 14) + f.seed * 40)), 6);
    const I = 0.5 + 9 * tw;
    pts.push(x, y, z, 1.0 * I, 0.74 * I, 0.36 * I, 1.0 + f.seed * 0.8);
  }
};

const factory: StageFactory = async ({gl, width, height}) => {
  const post = new Post(gl, width, height, {samples: 4});
  const w = await buildWorkshop(gl);
  const cam = perspective(30, 0.5, 600);
  const sparks = new Sparks(200, width, height);
  w.scene.add(sparks.mesh);
  const pts = new GlintPoints(400, height / 1920);
  w.scene.add(pts.points);
  const {sparks: sparkDefs, filings} = filingDefs(w);

  return {
    render(frame) {
      const t = absT('s4', frame);
      const k = easeInOutSine((t - 20) / 7);
      const c = w.contact;
      s4Camera(cam, c, k);
      cam.updateMatrixWorld();
      setClock(w, t);
      placeFile(w, t);
      w.file.visible = false; // filing is implied by sparks, filings and sound
      sparks.update(sparkDefs, t, {gravity: 98, drag: 6, shutter: 0.02, timeScale: 0.35, intensity: 9});
      const focus = cam.position.distanceTo(c);
      pts.begin();
      drawFilings(pts, filings, t, {slow: 0.35, floorY: 0});
      pts.end();
      pts.setDof(focus, 18);
      post.render(w.scene, cam, {
        time: t,
        bloom: 0.3,
        bloomThreshold: 1.0,
        flare: 0.25,
        flareThreshold: 2.6,
        exposure: 1.15,
        contrast: 1.06,
        saturation: 0.95,
        dof: {focus, aperture: 18, maxBlur: 24},
      });
    },
    dispose() {
      post.dispose();
    },
  };
};

export const S4Hands: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  if (assets.hands)
    return (
      <GradedVideo
        info={assets.hands}
        startSec={FOOTAGE.handsStart}
        rate={FOOTAGE.handsRate}
        durationInFrames={SCENES.s4.to - SCENES.s4.from}
      />
    );
  return <GLStage factory={f} assets={assets} />;
};

