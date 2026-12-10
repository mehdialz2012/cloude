import React, {useCallback} from 'react';
import * as THREE from 'three';
import {CUES} from '../config';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {NOISE} from '../gl/glsl';
import {Post} from '../gl/post';
import {clamp, easeInOutSine, invLerp, mulberry32, smoothstep} from '../lib/anim';
import {absT, ASPECT, disposeScene, perspective, SPRITE_FRAG, type SceneProps} from './common';

/** Narrow volumetric beam, evaluated in screen space (shared by the air and the motes). */
const BEAM = /* glsl */ `
uniform float uTime; uniform float uBeam; uniform float uAspect;
float beamI(vec2 uv){
  vec2 q = vec2((uv.x-0.5)*uAspect, uv.y);
  vec2 S = vec2(0.035, 1.22);
  vec2 D = normalize(vec2(-0.085, -1.0));
  vec2 r = q - S;
  float along = dot(r, D);
  float perp = r.x*D.y - r.y*D.x;
  float w = 0.012 + along*0.048;
  float core = exp(-pow(perp/w, 2.0)*2.4);
  float halo = exp(-pow(perp/(w*3.0), 2.0))*0.035;
  float fall = exp(-along*1.55) * smoothstep(-0.05, 0.10, along);
  // slow drifting density + streaks running down the beam
  float dens = fbm2(vec2(perp/w*1.4, along*1.6 - uTime*0.05), 4);
  float streak = vnoise2(vec2(perp/w*5.0 + 3.0, along*0.6 - uTime*0.02));
  float m = mix(0.35, 1.3, dens) * mix(0.7, 1.2, streak);
  return (core*m + halo) * fall * uBeam;
}`;

const AIR_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv;
${NOISE}
${BEAM}
void main(){
  float b = beamI(vUv);
  vec3 col = vec3(1.0, 0.80, 0.52) * b * 0.62;
  // the faintest warm floor-less ambience at the bottom of the beam
  col += vec3(0.010,0.008,0.006) * uBeam * smoothstep(0.6, 0.0, abs(vUv.x-0.48)) * smoothstep(0.55, 0.0, vUv.y);
  gl_FragColor = vec4(col, 1.0);
}`;

const MOTE_VERT = /* glsl */ `
${NOISE}
${BEAM}
attribute vec4 seed; // xyz phase, w size
uniform float uFocus, uAperture, uPx;
varying vec3 vColor; varying float vAlpha; varying float vSharp;
void main(){
  float t = uTime;
  vec3 p = position;
  p += vec3(sin(t*0.21*(0.6+seed.x) + seed.y*6.28), sin(t*0.17*(0.6+seed.y) + seed.z*6.28), sin(t*0.13 + seed.x*6.28)) * vec3(0.07, 0.06, 0.06);
  p.y += -t*0.018*(0.5+seed.z) + sin(t*0.08+seed.x*9.0)*0.05;
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  gl_Position = projectionMatrix*mv;
  vec2 uv = gl_Position.xy/gl_Position.w*0.5+0.5;
  float z = -mv.z;
  float coc = uAperture*abs(1.0 - uFocus/z);
  float base = (1.2 + seed.w*1.8);
  float size = base + coc;
  gl_PointSize = size*uPx;
  float lit = beamI(uv);
  float twinkle = 0.75 + 0.25*sin(t*(1.3+seed.y*2.0) + seed.z*20.0);
  vAlpha = lit * twinkle * 7.0 * pow(base/size, 1.5);
  vSharp = clamp(1.0 - coc/2.5, 0.0, 1.0);
  vColor = mix(vec3(1.0, 0.84, 0.6), vec3(1.0, 0.93, 0.8), seed.x);
}`;

const GLINT_FRAG = /* glsl */ `
precision highp float; varying vec2 vUv; uniform float uI; uniform float uRot;
void main(){
  vec2 p = (vUv-0.5)*2.0;
  float c = cos(uRot), s = sin(uRot);
  vec2 q = mat2(c,-s,s,c)*p;
  float r = length(p);
  float core = exp(-r*r*900.0)*3.0 + exp(-r*r*120.0)*0.5;
  float rays = exp(-abs(q.x)*160.0)*exp(-abs(q.y)*7.0) + exp(-abs(q.y)*160.0)*exp(-abs(q.x)*7.0);
  float rays2 = (exp(-abs(q.x+q.y)*200.0)*exp(-abs(q.x-q.y)*14.0) + exp(-abs(q.x-q.y)*200.0)*exp(-abs(q.x+q.y)*14.0))*0.35;
  vec3 gold = vec3(1.0, 0.78, 0.38);
  gl_FragColor = vec4(gold*(core + (rays+rays2)*0.9)*uI, 1.0);
}`;

const factory: StageFactory = ({gl, width, height}) => {
  const post = new Post(gl, width, height, {samples: 0});
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const cam = perspective(30, 0.1, 100);

  const common = {uTime: {value: 0}, uBeam: {value: 0}, uAspect: {value: ASPECT}};
  const air = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.999,1.0); }',
      fragmentShader: AIR_FRAG,
      uniforms: common,
      depthWrite: false,
    }),
  );
  air.frustumCulled = false;
  air.renderOrder = -1;
  scene.add(air);

  // dust motes
  const N = 1400;
  const rnd = mulberry32(11);
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - 0.5) * 3.0;
    pos[i * 3 + 1] = (rnd() - 0.5) * 7.5;
    pos[i * 3 + 2] = (rnd() - 0.5) * 9.0 - 0.5;
    seed[i * 4] = rnd();
    seed[i * 4 + 1] = rnd();
    seed[i * 4 + 2] = rnd();
    seed[i * 4 + 3] = rnd() ** 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const moteMat = new THREE.ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: SPRITE_FRAG,
    uniforms: {...common, uFocus: {value: 8}, uAperture: {value: 9}, uPx: {value: height / 1920}},
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    transparent: true,
  });
  const motes = new THREE.Points(g, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);

  // the one mote that turns to gold
  const glintMat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: GLINT_FRAG,
    uniforms: {uI: {value: 0}, uRot: {value: 0.2}},
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    transparent: true,
  });
  const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), glintMat);
  scene.add(glint);

  return {
    render(frame) {
      const t = absT('s1', frame);
      const beam = easeInOutSine(invLerp(CUES.beamFadeIn[0], CUES.beamFadeIn[1], t));
      common.uTime.value = t + 20.0;
      common.uBeam.value = beam;
      // slow weighted push-in
      const k = easeInOutSine(t / 6);
      cam.position.set(0.05 - 0.1 * k, 0.15 - 0.12 * k, 9.2 - 1.3 * k);
      cam.lookAt(0, 0.05, 0);
      cam.updateMatrixWorld();
      moteMat.uniforms.uFocus.value = cam.position.z;
      // gold glint at ~3 s: the mote drifts in, catches the light, then fades
      const tg = t - CUES.moteGlint;
      const glow = tg < 0 ? Math.exp(-((tg / 0.22) ** 2)) : Math.exp(-tg / 0.55) * (1 + 0.15 * Math.sin(tg * 9));
      const twinkle = 0.06 * smoothstep(1.4, 2.6, t) * beam;
      glintMat.uniforms.uI.value = Math.max(twinkle, glow * 9);
      glintMat.uniforms.uRot.value = 0.18 + tg * 0.06;
      glint.position.set(-0.04 + t * 0.004, 0.62 - t * 0.012, 0.6);
      glint.lookAt(cam.position);
      glint.scale.setScalar(0.7 + 0.5 * clamp(glow));
      post.render(scene, cam, {
        time: t,
        bloom: 0.3,
        bloomThreshold: 1.2,
        flare: 0.16,
        flareThreshold: 3.0,
        exposure: 1.0,
        contrast: 1.04,
        saturation: 0.95,
        lift: [0.012, 0.01, 0.008],
      });
    },
    dispose() {
      post.dispose();
      disposeScene(scene);
    },
  };
};

export const S1Darkness: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  return <GLStage factory={f} assets={assets} />;
};
