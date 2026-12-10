import React, {useCallback} from 'react';
import * as THREE from 'three';
import {CUES} from '../config';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {NOISE} from '../gl/glsl';
import {Post} from '../gl/post';
import {makeSparks, Sparks} from '../gl/sparks';
import {clamp, easeInCubic, easeInOutSine, fbm1, invLerp, mulberry32, smoothstep} from '../lib/anim';
import {absT, disposeScene, perspective, SPRITE_FRAG, type SceneProps} from './common';

const LIT_VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN;
void main(){ vL = position; vLN = normal; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;

/** Dark refractory / iron surfaces lit by the molten metal, with optional heat glow. */
const LIT_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform vec3 uCam; uniform vec3 uL0, uC0, uL1, uC1;
uniform vec3 uAlb; uniform float uRough; uniform float uHeatMode; uniform float uHeat; uniform vec3 uSpout;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN;
uniform float uFloor;
vec3 light(vec3 N, vec3 V, vec3 Lp, vec3 C, vec3 alb){
  vec3 Lv = Lp - vW; float d2 = dot(Lv,Lv); vec3 L = Lv*inversesqrt(d2);
  float ndl = max(dot(N,L),0.0); vec3 H = normalize(L+V);
  float sp = pow(max(dot(N,H),0.0), mix(120.0, 8.0, uRough))*(1.0-uRough)*0.9;
  return C*(alb*ndl + sp*ndl)/(1.0 + d2*2.2);
}
void main(){
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vW);
  float n = fbm3(vW*14.0, 3);
  vec3 alb = uAlb*(0.7 + 0.6*n);
  vec3 c = light(N, V, uL0, uC0, alb) + light(N, V, uL1, uC1, alb);
  if (uHeatMode > 0.5){
    // crucible: heat rises towards the lip, white-hot at the spout
    float inner = step(dot(vLN.xz, vL.xz), 0.0);
    float lip = smoothstep(0.26, 0.325, vL.y);
    float h = lip*0.75 + inner*(0.35 + 0.45*smoothstep(0.3, -0.1, vL.y)) + (1.0-inner)*smoothstep(0.1, 0.3, vL.y)*0.25 + exp(-dot(vL-uSpout, vL-uSpout)*90.0)*1.5;
    h *= (0.65 + 0.7*fbm3(vL*18.0 + 3.0, 3)) * uHeat;
    vec3 hc = mix(vec3(0.6,0.06,0.0), vec3(1.0,0.42,0.05), clamp(h,0.0,1.0));
    hc = mix(hc, vec3(1.0,0.85,0.5), clamp(h-1.0, 0.0, 1.0));
    c += hc*h*h*2.4;
    // rim light from the glowing smoke behind + faint radiant body heat
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    c += vec3(1.0, 0.45, 0.15)*rim*0.35*uHeat + vec3(0.5,0.08,0.0)*0.05*uHeat*(1.0-inner);
  }
  if (uFloor > 0.5){
    // the mold walls occlude the pool light in front of it
    float occl = smoothstep(0.15, 0.4, vW.z) * smoothstep(0.9, 0.45, abs(vW.x + 0.05));
    c *= 1.0 - 0.97*occl;
    c *= exp(-max(length(vW.xz) - 1.0, 0.0)*1.1);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/** Molten gold: emissive, flowing, hotter in the core. */
const MOLTEN_VERT = /* glsl */ `
${NOISE}
attribute float aS; attribute vec3 aCenter;
uniform float uTime;
varying vec3 vW; varying vec3 vN; varying float vS;
void main(){
  vS = aS;
  vec3 off = position - aCenter;
  float pinch = 1.0 + 0.22*(vnoise2(vec2(aS*26.0 - uTime*2.2, 1.0)) - 0.5) + 0.12*(vnoise2(vec2(aS*60.0 - uTime*4.0, 7.0))-0.5);
  vec3 wob = vec3(vnoise2(vec2(aS*6.0 - uTime*0.9, 3.0)) - 0.5, 0.0, vnoise2(vec2(aS*6.0 - uTime*0.9, 9.0)) - 0.5) * 0.012 * aS;
  vec3 p = aCenter + wob + off*pinch;
  vec4 w = modelMatrix*vec4(p,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normalize(off));
  gl_Position = projectionMatrix*viewMatrix*w;
}`;
const MOLTEN_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform vec3 uCam; uniform float uTime; uniform float uFront; uniform float uI;
varying vec3 vW; varying vec3 vN; varying float vS;
void main(){
  if (vS > uFront) discard;
  vec3 V = normalize(uCam - vW);
  float f = max(dot(normalize(vN), V), 0.0);
  float flow = fbm2(vec2(vS*9.0 - uTime*1.6, f*2.0), 4);
  vec3 core = vec3(1.0, 0.86, 0.52)*7.5;
  vec3 edge = vec3(1.0, 0.42, 0.08)*2.2;
  vec3 c = mix(edge, core, pow(f, 0.7)) * (0.72 + 0.55*flow);
  c *= smoothstep(uFront, uFront - 0.03, vS);
  gl_FragColor = vec4(c*uI, 1.0);
}`;

const POOL_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform float uTime; uniform float uI; uniform vec2 uHit; varying vec3 vW;
void main(){
  vec2 q = vW.xz;
  float d = length(q - uHit);
  float ripple = 0.5 + 0.5*sin(d*90.0 - uTime*9.0)*exp(-d*9.0);
  float crust = fbm2(q*22.0 + vec2(uTime*0.15, 0.0), 4);
  vec3 c = mix(vec3(1.0,0.35,0.05)*1.4, vec3(1.0,0.82,0.45)*5.0, clamp(exp(-d*5.0)*1.2 + ripple*0.25 - crust*0.35 + 0.15, 0.0, 1.0));
  gl_FragColor = vec4(c*uI, 1.0);
}`;

const SMOKE_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform float uTime; uniform float uI; uniform vec2 uGlow; varying vec2 vUv;
void main(){
  vec2 p = vUv*vec2(2.2, 4.0);
  float d = fbm2(p + vec2(0.0, -uTime*0.07) + fbm2(p*1.7 + uTime*0.03, 3), 5);
  float g = exp(-length((vUv - uGlow)*vec2(1.4, 0.9))*5.5);
  vec3 c = vec3(1.0, 0.45, 0.12)*pow(d, 2.6)*g*uI*smoothstep(0.30, 0.45, vUv.y)*smoothstep(0.0, 0.25, vUv.x)*smoothstep(1.0, 0.75, vUv.x);
  gl_FragColor = vec4(c, 1.0);
}`;

const EMBER_VERT = /* glsl */ `
attribute vec4 seed; uniform float uTime, uPx, uFocus, uAperture;
varying vec3 vColor; varying float vAlpha; varying float vSharp;
void main(){
  vec3 p = position;
  float t = uTime;
  p.y = mod(p.y + t*(0.06 + seed.x*0.08) + 1.5, 3.4) - 1.5;
  p.x += sin(t*0.5 + seed.y*6.28)*0.08;
  vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
  float z = -mv.z; float coc = uAperture*abs(1.0 - uFocus/z);
  float size = 1.5 + seed.w*1.5 + coc; gl_PointSize = size*uPx;
  vAlpha = (0.6 + 0.4*sin(t*2.0 + seed.z*30.0)) * 3.0 * pow((1.5+seed.w*1.5)/size, 1.6);
  vSharp = clamp(1.0 - coc/2.5, 0.0, 1.0);
  vColor = mix(vec3(1.0,0.35,0.06), vec3(1.0,0.6,0.2), seed.x);
}`;

/** Variable-radius tube along the pour (own generator so the shader knows the centre line). */
const pourGeometry = (S: THREE.Vector3, I: THREE.Vector3, rings = 160, seg = 18) => {
  const pos: number[] = [];
  const cen: number[] = [];
  const ss: number[] = [];
  const idx: number[] = [];
  const at = (s: number) => new THREE.Vector3(S.x - 0.11 * Math.sqrt(s) - 0.02 * s, S.y + (I.y - S.y) * s, S.z + (I.z - S.z) * s);
  for (let i = 0; i <= rings; i++) {
    const s = i / rings;
    const c = at(s);
    const tng = at(Math.min(1, s + 0.01)).sub(at(Math.max(0, s - 0.01))).normalize();
    const n = new THREE.Vector3().crossVectors(tng, new THREE.Vector3(0, 0, 1)).normalize();
    const b = new THREE.Vector3().crossVectors(tng, n).normalize();
    const R = 0.021 * (1 - 0.5 * Math.sqrt(s)) + 0.003;
    for (let j = 0; j < seg; j++) {
      const ph = (j / seg) * Math.PI * 2;
      const p = c.clone().addScaledVector(n, Math.cos(ph) * R).addScaledVector(b, Math.sin(ph) * R);
      pos.push(p.x, p.y, p.z);
      cen.push(c.x, c.y, c.z);
      ss.push(s);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const b2 = i * seg + ((j + 1) % seg);
      const c2 = (i + 1) * seg + j;
      const d = (i + 1) * seg + ((j + 1) % seg);
      idx.push(a, c2, b2, b2, c2, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(cen, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 1));
  g.setIndex(idx);
  return g;
};

const factory: StageFactory = ({gl, width, height}) => {
  const post = new Post(gl, width, height, {samples: 4});
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const cam = perspective(28, 0.1, 80);

  const lightU = {
    uCam: {value: new THREE.Vector3()},
    uL0: {value: new THREE.Vector3()},
    uC0: {value: new THREE.Color()},
    uL1: {value: new THREE.Vector3()},
    uC1: {value: new THREE.Color()},
  };
  const litMat = (alb: string, rough: number, heat = 0) =>
    new THREE.ShaderMaterial({
      vertexShader: LIT_VERT,
      fragmentShader: LIT_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        ...lightU,
        uAlb: {value: new THREE.Color(alb)},
        uRough: {value: rough},
        uHeatMode: {value: heat},
        uHeat: {value: 0},
        uSpout: {value: new THREE.Vector3(-0.29, 0.32, 0)},
        uFloor: {value: 0},
      },
    });

  // Crucible (lathe), pivoting near its base, tilting to the left to pour
  const prof = [
    [0.0, -0.36],
    [0.13, -0.355],
    [0.19, -0.31],
    [0.215, -0.2],
    [0.27, 0.18],
    [0.295, 0.3],
    [0.282, 0.325],
    [0.255, 0.31],
    [0.23, 0.18],
    [0.17, -0.22],
    [0.0, -0.27],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const crucibleMat = litMat('#2a211b', 0.75, 1);
  const crucible = new THREE.Mesh(new THREE.LatheGeometry(prof, 120), crucibleMat);
  const pivot = new THREE.Group();
  pivot.position.set(0.3, 0.52, 0);
  crucible.position.set(0, 0.25, 0);
  pivot.add(crucible);
  scene.add(pivot);

  // Molten surface: a level plane clipped to the crucible's inner volume
  const meltU = {uTime: {value: 0}, uInv: {value: new THREE.Matrix4()}, uI: {value: 1}};
  const melt = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.2),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; ${NOISE}
        uniform mat4 uInv; uniform float uTime, uI; varying vec3 vW;
        void main(){
          vec3 l = (uInv*vec4(vW,1.0)).xyz;
          float rIn = 0.17 + (l.y + 0.22)/(0.31 + 0.22)*(0.255 - 0.17);
          if (l.y < -0.22 || l.y > 0.31 || length(l.xz) > rIn - 0.004) discard;
          float crust = fbm2(vW.xz*26.0 + vec2(uTime*0.2, -uTime*0.1), 4);
          float edge = smoothstep(rIn*0.6, rIn, length(l.xz));
          vec3 c = mix(vec3(1.0,0.86,0.55)*6.0, vec3(1.0,0.45,0.1)*2.0, clamp(crust*0.9 + edge*0.5 - 0.2, 0.0, 1.0));
          gl_FragColor = vec4(c*uI, 1.0);
        }`,
      uniforms: meltU,
      side: THREE.DoubleSide,
    }),
  );
  melt.rotation.x = -Math.PI / 2;
  scene.add(melt);

  // Ingot mold + molten pool
  const moldMat = litMat('#1c1a19', 0.45);
  const mold = new THREE.Group();
  const block = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), moldMat);
    m.position.set(x, y, z);
    mold.add(m);
  };
  block(1.0, 0.06, 0.5, 0, -0.06, 0);
  block(1.0, 0.12, 0.08, 0, 0.03, 0.21);
  block(1.0, 0.12, 0.08, 0, 0.03, -0.21);
  block(0.08, 0.12, 0.34, 0.46, 0.03, 0);
  block(0.08, 0.12, 0.34, -0.46, 0.03, 0);
  const poolU = {uTime: {value: 0}, uI: {value: 0}, uHit: {value: new THREE.Vector2(0, 0)}};
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.34),
    new THREE.ShaderMaterial({vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: POOL_FRAG, uniforms: poolU}),
  );
  pool.rotation.x = -Math.PI / 2;
  mold.add(pool);
  mold.position.set(-0.05, -0.36, 0);
  scene.add(mold);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), litMat('#16130f', 0.8));
  floor.rotation.x = -Math.PI / 2;
  (floor.material as THREE.ShaderMaterial).uniforms.uFloor.value = 1;
  floor.position.y = -0.42;
  scene.add(floor);

  // Smoke backdrop, lit by the glow
  const smokeU = {uTime: {value: 0}, uI: {value: 0}, uGlow: {value: new THREE.Vector2(0.5, 0.42)}};
  const smoke = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 14),
    new THREE.ShaderMaterial({vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: SMOKE_FRAG, uniforms: smokeU, depthWrite: false}),
  );
  smoke.position.set(0, 0.6, -3.2);
  scene.add(smoke);

  // Embers (rising bokeh)
  const NE = 140;
  const rnd = mulberry32(5);
  const ep = new Float32Array(NE * 3);
  const es = new Float32Array(NE * 4);
  for (let i = 0; i < NE; i++) {
    ep.set([(rnd() - 0.5) * 4, rnd() * 3.4 - 1.5, -rnd() * 3.5 + 1.8], i * 3);
    es.set([rnd(), rnd(), rnd(), rnd() ** 2], i * 4);
  }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  eg.setAttribute('seed', new THREE.BufferAttribute(es, 4));
  const emberU = {uTime: {value: 0}, uPx: {value: height / 1920}, uFocus: {value: 7.5}, uAperture: {value: 22}};
  const embers = new THREE.Points(
    eg,
    new THREE.ShaderMaterial({vertexShader: EMBER_VERT, fragmentShader: SPRITE_FRAG, uniforms: emberU, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true}),
  );
  embers.frustumCulled = false;
  scene.add(embers);

  // Pour stream (geometry built once from the final pour pose)
  const pourU = {uTime: {value: 0}, uFront: {value: 0}, uI: {value: 1}, uCam: lightU.uCam};
  const spoutLocal = new THREE.Vector3(-0.295, 0.325 + 0.25, 0);
  const tiltAt = (t: number) => 0.18 + 0.62 * easeInOutSine(invLerp(CUES.crucibleTilt[0], CUES.crucibleTilt[1] + 0.15, t)) + 0.04 * smoothstep(14, 19.6, t);
  const spoutWorld = (t: number) => {
    pivot.rotation.z = tiltAt(t);
    pivot.updateMatrixWorld(true);
    return spoutLocal.clone().applyMatrix4(pivot.matrixWorld);
  };
  const hit = new THREE.Vector3(-0.2, mold.position.y - 0.0, 0.0);
  const S = spoutWorld(15);
  const pourMesh = new THREE.Mesh(
    pourGeometry(S, hit),
    new THREE.ShaderMaterial({vertexShader: MOLTEN_VERT, fragmentShader: MOLTEN_FRAG, uniforms: pourU}),
  );
  scene.add(pourMesh);
  poolU.uHit.value.set(hit.x, hit.z);

  // Sparks: splash at the mold, a few from the spout
  const tImpact = CUES.pourStart + 0.42;
  const sparks = new Sparks(700, width, height);
  scene.add(sparks.mesh);
  const splash = makeSparks(21, 420, (r) => {
    const a = r() * Math.PI * 2;
    const up = 0.9 + r() * 2.6;
    const out = 0.4 + r() * 1.5;
    return {
      born: tImpact + r() ** 1.4 * (CUES.pourEnd - tImpact),
      life: 0.6 + r() * 1.8,
      p0: new THREE.Vector3(hit.x + (r() - 0.5) * 0.05, hit.y + 0.02, hit.z + (r() - 0.5) * 0.05),
      v0: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out * 0.6),
      size: 0.9 + r() * 1.8,
      heat: 0.75 + r() * 0.25,
    };
  });
  const burst = makeSparks(22, 120, (r) => {
    const a = r() * Math.PI * 2;
    return {
      born: tImpact + r() * 0.25,
      life: 1.0 + r() * 2.0,
      p0: hit.clone(),
      v0: new THREE.Vector3(Math.cos(a) * (0.8 + r() * 2.2), 1.5 + r() * 3.2, Math.sin(a) * 0.8),
      size: 0.8 + r() * 1.6,
      heat: 0.85,
    };
  });
  const spoutSparks = makeSparks(23, 60, (r) => ({
    born: CUES.pourStart - 0.2 + r() * 5.5,
    life: 0.5 + r() * 1.0,
    p0: S.clone(),
    v0: new THREE.Vector3(-0.3 - r() * 0.8, 0.2 + r() * 1.2, (r() - 0.5) * 0.6),
    size: 0.8 + r() * 1.2,
    heat: 0.9,
  }));
  const allSparks = [...splash, ...burst, ...spoutSparks];

  return {
    render(frame) {
      const t = absT('s3', frame);
      const lt = t - 13;
      const k = easeInOutSine(lt / 7);
      // braam: a weighted micro-push on the pour
      const kick = Math.exp(-Math.max(0, t - CUES.pourStart) * 3) * smoothstep(CUES.pourStart - 0.05, CUES.pourStart + 0.05, t);
      cam.position.set(0.05 - 0.15 * k, 1.25 + 0.1 * k, 8.0 - 1.2 * k - 0.06 * kick);
      cam.lookAt(0.02, -0.2 + 0.02 * k, 0);
      cam.updateMatrixWorld();
      lightU.uCam.value.copy(cam.position);

      const sp = spoutWorld(t);
      crucible.updateMatrixWorld(true);
      meltU.uInv.value.copy(crucible.matrixWorld).invert();
      meltU.uTime.value = t;
      melt.position.set(pivot.position.x, Math.min(sp.y - 0.006, pivot.position.y + 0.42), 0);
      const front = easeInCubic(clamp((t - CUES.pourStart) / 0.45));
      pourU.uFront.value = front * 1.002;
      pourU.uTime.value = t;
      pourMesh.visible = t >= CUES.pourStart;
      const flick = 0.9 + 0.1 * fbm1(t * 6, 2);
      const heat = 0.55 + 0.45 * smoothstep(13, 14.2, t);
      crucibleMat.uniforms.uHeat.value = heat * flick;
      const poolI = smoothstep(tImpact - 0.02, tImpact + 1.2, t);
      poolU.uI.value = poolI * (0.9 + 0.1 * fbm1(t * 4, 3));
      poolU.uTime.value = t;
      // lights: one at the spout, one at the pool
      lightU.uL0.value.copy(sp).add(new THREE.Vector3(-0.05, -0.08, 0.2));
      (lightU.uC0.value as THREE.Color).setRGB(1.0, 0.55, 0.18).multiplyScalar(1.4 * heat * flick);
      lightU.uL1.value.set(hit.x, hit.y + 0.12, hit.z + 0.12);
      (lightU.uC1.value as THREE.Color).setRGB(1.0, 0.6, 0.22).multiplyScalar(0.2 + 4.0 * poolI * flick);
      smokeU.uTime.value = t;
      smokeU.uI.value = 0.05 + 0.16 * poolI;
      emberU.uTime.value = t;
      sparks.update(allSparks, t, {gravity: 3.2, drag: 0.7, shutter: 0.05, timeScale: 0.42, intensity: 4.5});
      post.render(scene, cam, {
        time: t,
        bloom: 0.45,
        bloomThreshold: 1.1,
        flare: 0.22,
        flareThreshold: 3.5,
        exposure: 1.0,
        contrast: 1.07,
        saturation: 1.0,
        dof: {focus: cam.position.distanceTo(new THREE.Vector3(0, 0.2, 0)), aperture: 6, maxBlur: 14},
        haze: {strength: 0.004 + 0.006 * poolI, center: [0.47, 0.6], radius: [0.2, 0.22]},
      });
    },
    dispose() {
      post.dispose();
      disposeScene(scene);
    },
  };
};

export const S3Fire: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  return <GLStage factory={f} assets={assets} />;
};
