import React, {useCallback} from 'react';
import * as THREE from 'three';
import {CUES} from '../config';
import {GlintPoints} from '../gl/glints';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {Post} from '../gl/post';
import {clamp, easeInOutCubic, easeInOutSine, invLerp, lerp, mulberry32, smootherstep, smoothstep} from '../lib/anim';
import {buildCard, CARD_H, CARD_T, CARD_W} from './card';
import {absT, perspective, type SceneProps} from './common';
import {s4Camera} from './S4Hands';
import {BANGLE_R, BANGLE_REST, BANGLE_TUBE, buildWorkshop, setClock} from './workshop';

/* ------------------------------------------------------------------ layout (cm) */
const CARD_POS = new THREE.Vector3(-0.5, CARD_T / 2, 4.0);
const CARD_ROT = -0.05;
const IMPACT = new THREE.Vector3(0.5, 0, 8.4); // first floor contact
const REST = new THREE.Vector3(0.6, 0, 10.5); // after the bounce, where it spins and settles
const FINAL_TARGET = new THREE.Vector3(-0.4, 0, 5.7);
const FINAL_POS = new THREE.Vector3(-0.45, 28.8, 23.7);

/* ------------------------------------------------------------------ bangle motion */
/** Centre height so that the lowest point of a ring with unit normal n touches the floor. */
const restHeight = (n: THREE.Vector3) => BANGLE_R * Math.sqrt(Math.max(0, 1 - n.y * n.y)) + BANGLE_TUBE * Math.abs(n.y);

const T_FREE = CUES.slip + 0.3;
const N0 = new THREE.Vector3(Math.sin(BANGLE_REST.rotY), 0, Math.cos(BANGLE_REST.rotY)); // standing ring normal
const N_IMPACT = new THREE.Vector3(Math.sin(0.95) * Math.cos(0.6), Math.cos(0.95), Math.sin(0.95) * Math.sin(0.6)).normalize(); // 54° tilt
const ALPHA0 = 0.4; // tilt (rad) when it lands after the bounce

type Pose = {pos: THREE.Vector3; n: THREE.Vector3};

/** Euler's-disk style decay: tilt alpha(t) and precession phase phi(t). */
const wobble = (t: number) => {
  const T0 = CUES.bounceLand;
  const T1 = CUES.settle;
  const u = clamp((t - T0) / (T1 - T0));
  const alpha = ALPHA0 * Math.pow(1 - u, 0.62);
  // phase: integral of an accelerating precession rate (numerically, deterministic)
  const steps = 160;
  let phi = 0.4;
  const dt = (Math.min(t, T1) - T0) / steps;
  for (let i = 0; i < steps && dt > 0; i++) {
    const uu = clamp((T0 + (i + 0.5) * dt - T0) / (T1 - T0));
    const a = ALPHA0 * Math.pow(1 - uu, 0.62) + 0.02;
    phi += dt * 6.5 * Math.pow(ALPHA0 / a, 0.55);
  }
  return {alpha, phi, u};
};

const bangleTipNormal = (alpha: number, phi: number) =>
  new THREE.Vector3(Math.sin(alpha) * Math.cos(phi), Math.cos(alpha), Math.sin(alpha) * Math.sin(phi)).normalize();

export const banglePose = (t: number): Pose => {
  if (t < CUES.slip) return {pos: BANGLE_REST.center.clone(), n: N0.clone()};
  if (t < T_FREE) {
    // slips off the V-slot, tipping forward
    const u = easeInOutSine((t - CUES.slip) / (T_FREE - CUES.slip));
    const n = N0.clone().lerp(new THREE.Vector3(N0.x, 0.35, N0.z), u * 0.6).normalize();
    return {pos: BANGLE_REST.center.clone().add(new THREE.Vector3(0.1 * u, -0.25 * u, 1.6 * u)), n};
  }
  if (t < CUES.impact) {
    // free fall, extreme slow motion (constant acceleration), slow tumble
    const u = (t - T_FREE) / (CUES.impact - T_FREE);
    const start = BANGLE_REST.center.clone().add(new THREE.Vector3(0.1, -0.25, 1.6));
    const nStart = N0.clone().lerp(new THREE.Vector3(N0.x, 0.35, N0.z), 0.6).normalize();
    const n = nStart.clone().lerp(N_IMPACT, smoothstep(0, 1, u)).normalize();
    const yEnd = restHeight(N_IMPACT);
    const y = start.y + (yEnd - start.y) * u * u;
    const xz = new THREE.Vector3(lerp(start.x, IMPACT.x, u), 0, lerp(start.z, IMPACT.z, Math.sqrt(u)));
    return {pos: new THREE.Vector3(xz.x, y, xz.z), n};
  }
  if (t < CUES.bounceLand) {
    // one small bounce, the ring turning towards its wobble attitude
    const u = (t - CUES.impact) / (CUES.bounceLand - CUES.impact);
    const nLand = bangleTipNormal(ALPHA0, 0.4);
    const n = N_IMPACT.clone().lerp(nLand, easeInOutSine(u)).normalize();
    const h = 1.6 * 4 * u * (1 - u);
    const p = IMPACT.clone().lerp(REST, u);
    p.y = restHeight(n) + h;
    return {pos: p, n};
  }
  // Euler's-disk wobble, then rest
  const {alpha, phi} = wobble(t);
  const n = bangleTipNormal(alpha, phi);
  const p = REST.clone();
  // the contact point rolls: the centre drifts on a small circle as it precesses
  p.x += Math.cos(phi) * Math.sin(alpha) * 0.5;
  p.z += Math.sin(phi) * Math.sin(alpha) * 0.5;
  p.y = BANGLE_R * Math.sin(alpha) + BANGLE_TUBE * Math.cos(alpha);
  if (t >= CUES.settle) {
    // final shimmy dies out
    const s = t - CUES.settle;
    p.y = BANGLE_TUBE + 0.03 * Math.exp(-s * 9) * Math.abs(Math.sin(s * 60));
  }
  return {pos: p, n};
};

/* ------------------------------------------------------------------ gold dust */
type Mote = {p0: THREE.Vector3; v: THREE.Vector3; settle: number; seed: number; size: number; haze: boolean};
const makeDust = () => {
  const rnd = mulberry32(77);
  const list: Mote[] = [];
  for (let i = 0; i < 700; i++) {
    const a = rnd() * Math.PI * 2;
    const sp = 1.0 + rnd() * 6.0;
    list.push({
      p0: IMPACT.clone().add(new THREE.Vector3(Math.cos(a) * 1.2 * rnd(), 0.15, Math.sin(a) * 1.2 * rnd())),
      v: new THREE.Vector3(Math.cos(a) * sp, 1.0 + rnd() * 4.0, Math.sin(a) * sp * 0.8 - 1.4 * rnd()),
      settle: 0.25 + rnd() * 0.9,
      seed: rnd(),
      size: 0.7 + rnd() * 1.2,
      haze: i < 60,
    });
  }
  return list;
};

/** Point on the card's top surface? (in card-local rotated rect) */
const onCard = (x: number, z: number) => {
  const dx = x - CARD_POS.x;
  const dz = z - CARD_POS.z;
  const c = Math.cos(-CARD_ROT);
  const s = Math.sin(-CARD_ROT);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) < CARD_W / 2 - 0.05 && Math.abs(lz) < CARD_H / 2 - 0.05;
};

/* ------------------------------------------------------------------ scene */
const factory: StageFactory = async ({gl, width, height, assets}) => {
  const post = new Post(gl, width, height, {samples: 4});
  const w = await buildWorkshop(gl);
  const cam = perspective(35, 0.5, 900);
  const {card, sweep: cardSweep} = await buildCard(w.env, assets);
  card.position.copy(CARD_POS);
  card.rotation.y = CARD_ROT;
  w.scene.add(card);

  // Floor key: a soft pool of warm light around the card
  const floorKey = new THREE.SpotLight(0xffe6c4, 1.5, 0, 0.42, 1, 0);
  floorKey.position.set(-28, 75, 26);
  floorKey.target.position.copy(FINAL_TARGET);
  w.scene.add(floorKey, floorKey.target);

  const pts = new GlintPoints(900, height / 1920);
  w.scene.add(pts.points);
  const dust = makeDust();
  const q = new THREE.Quaternion();
  const startCam = new THREE.Vector3();
  const startTgt = new THREE.Vector3();
  const tmpCam = perspective(35);
  s4Camera(tmpCam, w.contact, 1, startTgt);
  startCam.copy(tmpCam.position);

  return {
    render(frame) {
      const t = absT('s5', frame);
      setClock(w, t);
      w.file.visible = false;

      // ---- bangle
      const pose = banglePose(t);
      w.bangle.position.copy(pose.pos);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pose.n);
      w.bangle.quaternion.copy(q);

      // ---- camera: tilt down with the fall, then a weighted crane to floor level
      const pos = new THREE.Vector3();
      const follow = smoothstep(CUES.slip + 0.15, CUES.slip + 0.7, t);
      const toFinal = smootherstep(CUES.impact + 0.5, 32.7, t);
      const tgt = startTgt.clone().lerp(pose.pos, follow).lerp(FINAL_TARGET, toFinal);
      const craneA = easeInOutSine(invLerp(CUES.slip, CUES.impact, t));
      const mid = startCam.clone().add(new THREE.Vector3(1.5, -6, 10));
      pos.copy(startCam).lerp(mid, craneA);
      const craneB = easeInOutCubic(invLerp(CUES.impact - 0.1, 32.7, t));
      const arc = new THREE.Vector3(5, 0, 6).multiplyScalar(Math.sin(craneB * Math.PI) * 1.0);
      pos.lerp(FINAL_POS, craneB).add(arc);
      // very slow push during the hold
      const hold = smoothstep(32.7, 36, t);
      pos.lerp(FINAL_TARGET, 0.035 * hold);
      cam.position.copy(pos);
      cam.lookAt(tgt);
      cam.updateMatrixWorld();

      // ---- focus: on the bangle, then rack to the card
      const dB = cam.position.distanceTo(pose.pos);
      const dC = cam.position.distanceTo(CARD_POS);
      const rack = easeInOutSine(invLerp(CUES.rackFocus[0], CUES.rackFocus[1], t));
      const focus = lerp(dB, dC, rack);
      const aperture = lerp(14, 44, smoothstep(29.5, 32.0, t));

      // ---- light sweep across the card
      const sw = invLerp(CUES.sweep[0], CUES.sweep[1], t);
      const swOn = smoothstep(0, 0.12, sw) * (1 - smoothstep(0.88, 1, sw));
      const swPos = lerp(-0.26, 0.26, easeInOutSine(sw));
      cardSweep.pos.value = swPos;
      cardSweep.intensity.value = 6.0 * swOn;
      const camToCard = cam.position.distanceTo(CARD_POS);

      // ---- gold dust: puff on impact, drifting down, settling (some on the card)
      pts.begin();
      if (t >= CUES.impact) {
        const a = t - CUES.impact;
        for (const m of dust) {
          const drag = 1.6;
          const k = (1 - Math.exp(-drag * a)) / drag;
          const x = m.p0.x + m.v.x * k * 0.6;
          const z = m.p0.z + m.v.z * k * 0.6;
          let y = m.p0.y + m.v.y * k * 0.55 - m.settle * Math.max(0, a - 0.5) * 0.9;
          const floorY = onCard(x, z) ? CARD_T + 0.01 : 0.02;
          y = Math.max(y, floorY);
          const settled = y <= floorY + 0.001;
          // glint: twinkle, and catch the sweep when it passes over them
          const tw = Math.pow(Math.max(0, Math.sin(t * (5 + m.seed * 9) + m.seed * 50)), 8);
          const sweepX = cam.position.x + swPos * camToCard;
          const catchSweep = swOn * Math.exp(-((x - sweepX) ** 2) / 3) * (0.3 + 0.7 * Math.pow(m.seed, 3));
          let I = ((settled ? 0.25 : 0.7) + 3.0 * tw + 10 * catchSweep) * smoothstep(0.0, 0.6, a);
          if (m.haze) {
            // soft puff: large dim discs that fade out
            I = 0.035 * Math.exp(-a * 1.1) * smoothstep(0.0, 0.25, a);
            pts.push(x, y + 0.8, z, I, I * 0.72, I * 0.36, 26 + m.seed * 26);
            continue;
          }
          I *= Math.exp(-Math.max(0, a - 6) * 0.3);
          pts.push(x, y, z, 1.0 * I, 0.76 * I, 0.4 * I, m.size);
        }
      }
      pts.end();
      pts.setDof(focus, aperture, 26);

      post.render(w.scene, cam, {
        time: t,
        bloom: 0.3,
        bloomThreshold: 1.0,
        flare: 0.22,
        flareThreshold: 2.4,
        exposure: 1.12,
        contrast: 1.06,
        saturation: 0.96,
        dof: {focus, aperture, maxBlur: 26},
      });
    },
    dispose() {
      post.dispose();
    },
  };
};

export const S5Drop: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  return <GLStage factory={f} assets={assets} />;
};

