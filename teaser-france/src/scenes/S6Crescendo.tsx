import React, {useCallback} from 'react';
import {AbsoluteFill, Sequence} from 'remotion';
import * as THREE from 'three';
import {COLORS, CUES, FOOTAGE, LOOK, SCENES, VIDEO, type S6Kind} from '../config';
import {GradedVideo} from '../footage/GradedVideo';
import {goldMaterial, makeStudioEnv} from '../gl/env';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {NOISE} from '../gl/glsl';
import {velvetMaterial} from '../gl/materials';
import {Post, type PostParams} from '../gl/post';
import {easeInOutSine, easeOutCubic, lerp} from '../lib/anim';
import {absT, ASPECT, perspective, type SceneProps} from './common';

/** Shot table in absolute seconds. */
export const S6_SHOTS = (() => {
  let t = SCENES.s6.from / VIDEO.fps;
  return CUES.s6Shots.map((s, i) => {
    const r = {kind: s.kind as S6Kind, start: t, dur: s.dur, index: i};
    t += s.dur;
    return r;
  });
})();

/* velvet surface: soft folds */
const fold = (x: number, z: number) =>
  0.35 * Math.sin(x * 0.21 + 1.3) * Math.sin(z * 0.17 + 0.4) + 0.18 * Math.sin(x * 0.53 - z * 0.37 + 2.0) + 0.06 * Math.sin(x * 1.3 + z * 1.1);

const velvetGeometry = () => {
  const g = new THREE.PlaneGeometry(80, 80, 260, 260);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, fold(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
};

/* hair-thin cable chain along a curve: alternating links */
const chainMesh = (pts: THREE.Vector3[], mat: THREE.Material, link = 0.16, wire = 0.024) => {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const len = curve.getLength();
  const n = Math.floor(len / (link * 0.78));
  const geo = new THREE.TorusGeometry(link * 0.34, wire, 10, 28);
  geo.scale(1.45, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const p = curve.getPointAt(u);
    const tg = curve.getTangentAt(u).normalize();
    const ref = Math.abs(tg.dot(up)) > 0.9 ? new THREE.Vector3(1, 0, 0) : up;
    const side = new THREE.Vector3().crossVectors(ref, tg).normalize();
    const nrm = new THREE.Vector3().crossVectors(tg, side).normalize();
    // link plane alternates between flat and upright
    const zAxis = i % 2 === 0 ? nrm : side;
    const yAxis = new THREE.Vector3().crossVectors(zAxis, tg).normalize();
    m.makeBasis(tg, yAxis, zAxis).setPosition(p);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
};

const IRIS_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv;
${NOISE}
uniform float uTime, uAspect, uGlint, uK;
void main(){
  // macro of an iris under the upper lid's shadow: no face, just the eye's surface
  vec2 p = (vUv - 0.5)*vec2(uAspect, 1.0)*1.25;
  p -= vec2(0.04, -0.03 + 0.015*uK);
  float r = length(p); float a = atan(p.y, p.x);
  float irisR = 0.42, pupilR = 0.13 + 0.004*sin(uTime*2.1);
  // domain-warped radial stroma
  vec2 wp = vec2(a*7.0, r*6.0);
  float warp = fbm2(wp*0.7 + 1.7, 3);
  float w = a + 0.09*(warp - 0.5);
  float fib = fbm2(vec2(w*24.0, r*4.0 + warp), 5);
  float fib2 = fbm2(vec2(w*60.0, r*9.0), 3);
  float fine = vnoise2(vec2(w*160.0, r*20.0));
  float crypt = smoothstep(0.58, 0.78, fbm2(vec2(w*6.0, r*9.0) + 3.1, 4));
  float collR = 0.215 + 0.025*(fbm2(vec2(a*2.5, 1.0), 3) - 0.5);
  float coll = smoothstep(0.035, 0.0, abs(r - collR));
  vec3 outer = vec3(0.06, 0.034, 0.015), inner = vec3(0.26, 0.15, 0.05);
  float radial = smoothstep(irisR, pupilR + 0.02, r);
  vec3 iris = mix(outer, inner, radial*radial);
  iris *= 0.35 + 0.85*fib*fib + 0.35*fib2 + 0.15*fine;
  iris = mix(iris, iris*0.45, crypt*smoothstep(collR + 0.12, collR, r));
  iris += vec3(0.05, 0.03, 0.01)*coll*fib2;
  // gold flecks near the collarette
  float fl = smoothstep(0.82, 0.97, vnoise2(vec2(w*80.0, r*60.0)))*smoothstep(0.1, 0.0, abs(r - collR - 0.03));
  iris += vec3(0.09, 0.055, 0.016)*fl*fib2;
  // limbal ring
  iris *= 1.0 - 0.85*smoothstep(irisR - 0.08, irisR, r);
  float pupil = smoothstep(pupilR + 0.008, pupilR - 0.006, r + 0.004*(fib2 - 0.5));
  vec3 c = mix(iris, vec3(0.003), pupil);
  c = mix(c, vec3(0.022, 0.019, 0.016)*(1.0 - smoothstep(0.45, 0.75, r)), smoothstep(irisR - 0.005, irisR + 0.02, r));
  // upper lid shadow, lower falloff
  float lid = smoothstep(0.02, 0.27, p.y + 0.05*sin(p.x*4.0 + 0.5));
  c *= 1.0 - 0.96*lid;
  c *= 1.0 - 0.6*smoothstep(-0.2, -0.48, p.y);
  // corneal reflections: a small curved gold arc (the bangle) and a soft window
  vec2 q = p - vec2(-0.06 + 0.03*uK, 0.0);
  q *= 1.0 + 1.2*dot(q,q);
  float rr = length(q*vec2(1.0, 1.7));
  float ring = exp(-pow((rr - 0.075)/0.006, 2.0));
  ring *= smoothstep(-0.2, 0.8, sin(atan(q.y, q.x) - 0.9));
  c += vec3(1.0, 0.68, 0.28)*ring*1.3*uGlint;
  vec2 wq = (p - vec2(0.1, 0.045))*vec2(1.4, 1.0);
  float win = exp(-pow(length(max(abs(wq) - vec2(0.006, 0.01), 0.0))/0.006, 2.0));
  c += vec3(1.0, 0.9, 0.75)*win*0.8*uGlint;
  // wet corneal sheen
  c += vec3(0.02, 0.015, 0.01)*smoothstep(0.42, 0.0, r)*(0.4 + 0.6*smoothstep(-0.3, 0.3, p.y));
  gl_FragColor = vec4(c, 1.0);
}`;

const factory: StageFactory = async ({gl, width, height}) => {
  const post = new Post(gl, width, height, {samples: 4});
  const env = await makeStudioEnv(gl, {hdrIntensity: 0.12});
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const cam = perspective(30, 0.05, 300);

  const velvet = new THREE.Mesh(velvetGeometry(), velvetMaterial(env));
  scene.add(velvet);
  const gold = goldMaterial(env, {roughness: LOOK.gold.roughness, color: COLORS.goldMetal, envIntensity: 0.35});

  // 1. chain (S-curve resting on the velvet)
  const chainPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const x = lerp(-6, 6, u);
    const z = Math.sin(u * Math.PI * 1.6) * 1.8;
    chainPts.push(new THREE.Vector3(x, fold(x, z) + 0.03, z));
  }
  const chainCurve = new THREE.CatmullRomCurve3(chainPts, false, 'centripetal');
  const chain = chainMesh(chainPts, gold);
  scene.add(chain);

  // 2. slim bangle standing on edge
  const bangle = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.12, 40, 400), gold);
  const bangleBase = new THREE.Vector3(30, fold(30, 0) + 3.32, 0);
  bangle.position.copy(bangleBase);
  scene.add(bangle);

  // 3. delicate solitaire ring
  const ring = new THREE.Group();
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.055, 32, 220), gold));
  const head = new THREE.Group();
  for (let k = 0; k < 4; k++) {
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.3, 10), gold);
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    prong.position.set(Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.15);
    prong.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
    head.add(prong);
  }
  // a black room with many small lights: facets flash black or white, as a real brilliant does
  const stoneBoxes = Array.from({length: 26}, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 26, rr = Math.sqrt(1 - y * y), a = i * 2.39996;
    return {pos: [Math.cos(a) * rr * 9, y * 9, Math.sin(a) * rr * 9] as [number, number, number], size: [3.2, 3.2] as [number, number], intensity: i % 3 === 0 ? 7 : 3.5};
  });
  const stoneEnv = await makeStudioEnv(gl, {hdrIntensity: 0, boxes: stoneBoxes, blur: 0});
  // brilliant stone: mirror-like facets that pick up the softboxes, a little iridescent fire
  const stoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f4f6,
    metalness: 1,
    roughness: 0.02,
    envMap: stoneEnv,
    envMapIntensity: 2.4,
    flatShading: true,
    iridescence: 0.9,
    iridescenceIOR: 1.8,
    iridescenceThicknessRange: [180, 620],
  });
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 0.07, 16, 1), stoneMat);
  crown.position.y = 0.2;
  const pav = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.19, 16, 1), stoneMat);
  pav.rotation.x = Math.PI;
  pav.position.y = 0.07;
  head.add(crown, pav);
  head.position.y = 0.9;
  head.scale.setScalar(0.78);
  ring.add(head);
  ring.position.set(-30, fold(-30, 0) + 0.95, 0);
  ring.rotation.set(0.0, 0.5, 0.18);
  scene.add(ring);

  // 4. tiny pendant on a hair-thin chain
  const pendant = new THREE.Group();
  // domed coin with a rounded rim so reflections roll across it
  const coinProfile: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = i / 24;
    coinProfile.push(new THREE.Vector2(0.3 * a, 0.03 + 0.022 * (1 - a * a)));
  }
  for (let i = 1; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    coinProfile.push(new THREE.Vector2(0.3 + 0.03 * Math.sin(a), 0.03 * Math.cos(a)));
  }
  for (let i = 24; i >= 0; i--) {
    const a = i / 24;
    coinProfile.push(new THREE.Vector2(0.3 * a, -0.03 - 0.008 * (1 - a * a)));
  }
  const disc = new THREE.Mesh(new THREE.LatheGeometry(coinProfile, 96), gold);
  disc.rotation.x = Math.PI / 2;
  pendant.add(disc);
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 10, 40), gold);
  bail.position.y = 0.41;
  pendant.add(bail);
  const pchain = chainMesh(
    Array.from({length: 8}, (_, i) => new THREE.Vector3(0, 0.47 + i * 0.9, 0)),
    gold,
    0.12,
    0.016,
  );
  pendant.add(pchain);
  const pendantPivot = new THREE.Group();
  pendantPivot.position.set(0, 4.5, -30);
  pendant.position.y = -3.0;
  pendantPivot.add(pendant);
  scene.add(pendantPivot);

  // eye (separate full-screen scene)
  const eyeScene = new THREE.Scene();
  const eyeU = {uTime: {value: 0}, uAspect: {value: ASPECT}, uGlint: {value: 1}, uK: {value: 0}};
  const eyeQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.5,1.0); }', fragmentShader: IRIS_FRAG, uniforms: eyeU}),
  );
  eyeQuad.frustumCulled = false;
  eyeScene.add(eyeQuad);
  const eyeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // the single moving light
  const spot = new THREE.SpotLight(0xffe4bd, 30, 0, 0.32, 0.85, 0);
  scene.add(spot, spot.target);

  const shotAt = (t: number) => S6_SHOTS.find((s) => t >= s.start && t < s.start + s.dur) ?? S6_SHOTS[S6_SHOTS.length - 1];

  return {
    render(frame) {
      const t = absT('s6', frame);
      const shot = shotAt(t);
      const u = Math.min(1, (t - shot.start) / shot.dur);
      const e = easeInOutSine(u);
      const p: PostParams = {time: t, bloom: 0.35, bloomThreshold: 1.0, flare: 0.3, flareThreshold: 2.2, exposure: 1.15, contrast: 1.08};
      chain.visible = shot.kind === 'chain' || shot.kind === 'chain2';
      bangle.visible = shot.kind === 'bangle' || shot.kind === 'bangle2' || shot.kind === 'glint';
      ring.visible = shot.kind === 'ring' || shot.kind === 'ring2';
      pendantPivot.visible = shot.kind === 'pendant';
      velvet.visible = shot.kind !== 'eye';

      if (shot.kind === 'eye') {
        eyeU.uTime.value = t;
        eyeU.uK.value = e;
        eyeU.uGlint.value = 0.6 + 0.6 * Math.sin(u * Math.PI);
        post.render(eyeScene, eyeCam, {...p, bloom: 0.4, flare: 0.35, exposure: 1.0});
        return;
      }
      let focusPt = new THREE.Vector3();
      let aperture = 20;
      switch (shot.kind) {
        case 'chain': {
          const fp = chainCurve.getPointAt(lerp(0.38, 0.58, e));
          cam.position.set(fp.x - 1.2, fp.y + 4.6, fp.z + 3.4);
          focusPt = fp;
          cam.lookAt(fp.x, fp.y, fp.z);
          spot.position.set(fp.x + lerp(-9, 7, e), 9, 4);
          spot.target.position.copy(fp);
          aperture = 22;
          p.flare = 0.16;
          break;
        }
        case 'chain2': {
          const fp = chainCurve.getPointAt(lerp(0.74, 0.8, e));
          cam.position.set(fp.x + 1.0, fp.y + 1.5, fp.z + 1.7);
          focusPt = fp;
          cam.lookAt(fp.x, fp.y, fp.z);
          spot.position.set(fp.x + lerp(7, -5, e), 6, fp.z - 2);
          spot.target.position.copy(fp);
          aperture = 26;
          break;
        }
        case 'bangle':
        case 'bangle2': {
          const k2 = shot.kind === 'bangle2';
          bangle.rotation.set(0, (t - 36) * 0.9 + (k2 ? 1.7 : 0.2), 0);
          const d = k2 ? 9 : 15;
          cam.position.set(bangleBase.x + lerp(-1.5, 1.5, e), bangleBase.y + (k2 ? 2.5 : 0.8), d - (k2 ? 0 : 2.5 * e));
          cam.lookAt(bangleBase.x, bangleBase.y + (k2 ? 2.4 : 0), 0);
          focusPt = bangleBase.clone().add(new THREE.Vector3(0, 0, 3));
          spot.position.set(bangleBase.x + lerp(-12, 12, e), bangleBase.y + 10, 6);
          spot.target.position.copy(bangleBase);
          aperture = k2 ? 18 : 12;
          if (k2) p.flare = 0.55;
          break;
        }
        case 'ring':
        case 'ring2': {
          const k2 = shot.kind === 'ring2';
          const c = ring.position.clone().add(new THREE.Vector3(0, 0.95, 0));
          const d = k2 ? 3.0 : 4.2;
          const ang = lerp(-0.5, 0.25, e) + (k2 ? 0.8 : 0);
          cam.position.set(c.x + Math.sin(ang) * d, c.y + (k2 ? 0.35 : 0.9), c.z + Math.cos(ang) * d);
          cam.lookAt(c.x, c.y - (k2 ? 0.05 : 0.45), c.z);
          focusPt = c.clone();
          spot.position.set(c.x + lerp(-6, 6, e), c.y + 7, c.z + 3);
          spot.target.position.copy(c);
          aperture = k2 ? 34 : 22;
          if (k2) p.flare = 0.5;
          break;
        }
        case 'glint': {
          // the last frames before black: one star of light running along the bangle's edge
          bangle.rotation.set(0, 0.35 + u * 0.25, 0);
          const c = bangleBase.clone().add(new THREE.Vector3(0, 3.2, 0));
          cam.position.set(c.x + 0.6, c.y + 0.5, c.z + 3.4);
          cam.lookAt(c.x, c.y - 0.2, c.z);
          focusPt = c.clone();
          spot.position.set(c.x + lerp(-7, 7, u), c.y + 5, c.z + 5);
          spot.target.position.copy(c);
          aperture = 30;
          p.flare = 0.9;
          p.bloom = 0.6;
          p.exposure = 0.7 + 0.9 * Math.sin(u * Math.PI);
          break;
        }
        case 'pendant': {
          pendantPivot.rotation.set(0.04 * Math.sin(t * 2.0), 0.5 * Math.sin(t * 0.9) - 0.25, 0.05 * Math.sin(t * 1.4));
          pendantPivot.updateMatrixWorld(true);
          const c = disc.getWorldPosition(new THREE.Vector3());
          cam.position.set(c.x + lerp(-0.5, 0.4, e), c.y + 0.35, c.z + lerp(3.6, 3.1, e));
          cam.lookAt(c.x, c.y + 0.12, c.z);
          focusPt = c.clone();
          spot.position.set(c.x + lerp(-5, 5, e), c.y + 6, c.z + 4);
          spot.target.position.copy(c);
          aperture = 26;
          break;
        }
      }
      cam.updateMatrixWorld();
      // a quick weighted push at the head of every cut
      const punch = 1 + 0.03 * (1 - easeOutCubic(Math.min(1, u * 3)));
      cam.fov = 30 / punch;
      cam.updateProjectionMatrix();
      p.dof = {focus: cam.position.distanceTo(focusPt), aperture, maxBlur: 26};
      post.render(scene, cam, p);
    },
    dispose() {
      post.dispose();
    },
  };
};

export const S6Crescendo: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  const sceneStart = SCENES.s6.from;
  return (
    <AbsoluteFill>
      <GLStage factory={f} assets={assets} />
      {S6_SHOTS.map((s) => {
        const clip = assets.jewelry[s.index];
        if (!clip) return null;
        const from = Math.round(s.start * VIDEO.fps) - sceneStart;
        const dur = Math.max(1, Math.round(s.dur * VIDEO.fps));
        return (
          <Sequence key={s.index} from={from} durationInFrames={dur} layout="none">
            <GradedVideo info={clip} startSec={FOOTAGE.jewelryStart} rate={FOOTAGE.jewelryRate} durationInFrames={dur} zoom={1.08} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
