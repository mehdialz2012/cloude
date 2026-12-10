import React, {useCallback} from 'react';
import {AbsoluteFill} from 'remotion';
import * as THREE from 'three';
import {CUES, FOOTAGE, SCENES, VIDEO} from '../config';
import {GradedVideo} from '../footage/GradedVideo';
import {makeStudioEnv} from '../gl/env';
import {GlintPoints} from '../gl/glints';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {NOISE} from '../gl/glsl';
import {Post} from '../gl/post';
import {clamp, easeInOutSine, fbm1, invLerp, lerp, mulberry32, smoothstep} from '../lib/anim';
import {absT, perspective, type SceneProps} from './common';

/* ------------------------------------------------------------------ layout (metres) */
const DOOR_HW = 1.3; // half width of the shop opening
const DOOR_H = 2.8;
const SRC = new THREE.Vector3(0.1, 2.45, -3.3); // the shop's light, deep inside
const LIGHT = new THREE.Color(1.0, 0.7, 0.36);

/** Height of the shutter's bottom edge (the open gap) at time t. */
const openHeight = (t: number) => {
  const [a, b] = CUES.shutter;
  const u = invLerp(a, b, t);
  // motor engages with a small hitch, then a steady, weighted climb that eases into the housing
  const hitch = 0.02 * Math.sin(clamp(u / 0.08) * Math.PI) * (1 - smoothstep(0, 0.1, u));
  const climb = easeInOutSine(u) * 0.86 + u * 0.14;
  return 0.012 + (DOOR_H + 0.05) * clamp(climb) + hitch;
};

/** Light level of the interior (1 = full). */
const lightLevel = (t: number) => {
  const open = invLerp(CUES.shutter[0], CUES.shutter[1], t);
  const hit = Math.exp(-Math.max(0, t - CUES.finalHit) * 2.2) * smoothstep(CUES.finalHit - 0.05, CUES.finalHit + 0.05, t);
  return (0.55 + 0.45 * smoothstep(0, 1, open)) * (1 + 0.35 * hit) * (1 + 0.025 * fbm1(t * 1.3, 7));
};

/* the same beam test in GLSL and JS: is P lit through the opening, and how strongly */
const BEAM_GLSL = /* glsl */ `
uniform vec3 uSrc; uniform float uOpenH, uLevel, uTime;
const float DOOR_HW = ${DOOR_HW.toFixed(3)};
float beamMask(vec3 P, out vec2 X){
  vec3 d = P - uSrc;
  float s = -uSrc.z / max(d.z, 1e-3);
  X = uSrc.xy + d.xy*s;
  float pen = 0.015 + 0.55*max(P.z, 0.0)/max(d.z, 1e-3);
  float inx = smoothstep(DOOR_HW + pen, DOOR_HW - pen, abs(X.x));
  float iny = smoothstep(-pen, pen, X.y)*smoothstep(uOpenH + pen, uOpenH - pen, X.y);
  return inx*iny*step(0.0, P.z);
}
float beamI(vec3 P, out vec2 X){
  float m = beamMask(P, X);
  vec3 d = P - uSrc;
  return m*uLevel*21.0/dot(d, d);
}
vec3 interiorL(vec2 X){
  // radiance seen through the opening: warm, brightest at counter height
  float g = 0.45 + 0.55*exp(-pow((X.y - 1.0)/0.8, 2.0));
  g *= 0.75 + 0.25*cos(X.x*1.2);
  return vec3(1.0, 0.62, 0.27)*g*uLevel*1.6;
}
`;
const beamJS = (P: THREE.Vector3, openH: number, level: number) => {
  if (P.z <= 0) return 0;
  const dz = P.z - SRC.z;
  const s = -SRC.z / dz;
  const Xx = SRC.x + (P.x - SRC.x) * s;
  const Xy = SRC.y + (P.y - SRC.y) * s;
  const pen = 0.015 + (0.55 * P.z) / dz;
  const inx = smoothstep(DOOR_HW + pen, DOOR_HW - pen, Math.abs(Xx));
  const iny = smoothstep(-pen, pen, Xy) * smoothstep(openH + pen, openH - pen, Xy);
  return (inx * iny * level * 21.0) / P.distanceToSquared(SRC);
};

const W_VERT = /* glsl */ `
varying vec3 vW; varying vec3 vN;
void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;

/* wet street: lit by the beam, mirror-ish puddles reflect the opening (stretched like real wet asphalt) */
const STREET_FRAG = /* glsl */ `
precision highp float; varying vec3 vW;
${NOISE}
${BEAM_GLSL}
void main(){
  vec3 P = vW;
  float puddle = smoothstep(0.36, 0.54, fbm2(P.xz*vec2(0.55, 0.3) + 4.0, 4));
  float rough = mix(0.34, 0.035, puddle);
  vec2 g = vec2(vnoise2(P.xz*38.0), vnoise2(P.xz*38.0 + 7.3)) - 0.5;
  vec2 g2 = vec2(vnoise2(P.xz*6.0 + 2.0), vnoise2(P.xz*6.0 + 9.0)) - 0.5;
  vec3 N = normalize(vec3((g.x*0.7 + g2.x*0.4)*rough, 1.0, (g.y*0.7 + g2.y*0.4)*rough));
  vec3 V = normalize(P - cameraPosition);
  vec2 X;
  float I = beamI(P, X);
  float shaft = 0.6 + 0.4*fbm2(X*vec2(2.2, 1.0) + 1.3, 3);
  vec3 Ld = normalize(uSrc - P);
  float NL = max(dot(N, Ld), 0.0);
  float stone = 0.55 + 0.9*fbm2(P.xz*2.6, 4);
  vec3 albedo = vec3(0.13, 0.115, 0.1)*stone*(1.0 - 0.75*puddle);
  vec3 col = albedo*I*NL*shaft*vec3(1.0, 0.7, 0.36)*2.6;
  // glossy sheen of the lit ground
  vec3 H = normalize(Ld - V);
  col += vec3(1.0, 0.7, 0.36)*I*shaft*pow(max(dot(N, H), 0.0), mix(18.0, 400.0, puddle))*0.25;
  // reflection of the opening
  vec3 R = reflect(V, N);
  if (R.z < -1e-3) {
    float s = -P.z / R.z;
    vec3 Q = P + R*s;
    float wx = 0.012 + rough*s*0.22;
    float wy = 0.012 + rough*s*1.3;
    float inx = smoothstep(DOOR_HW + wx, DOOR_HW - wx, abs(Q.x));
    float iny = smoothstep(-wy, wy, Q.y)*smoothstep(uOpenH + wy, uOpenH - wy, Q.y);
    float F = 0.03 + 0.97*pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0);
    col += F*inx*iny*interiorL(Q.xy)*mix(0.35, 1.4, puddle)/(1.0 + rough*s*3.0);
  }
  // a hint of night: almost nothing
  col += albedo*0.004;
  gl_FragColor = vec4(col, 1.0);
}`;

/* inside the shop: a warm glow with soft counter and shelf shapes (out of focus) */
const INTERIOR_FRAG = /* glsl */ `
precision highp float; varying vec3 vW;
${NOISE}
${BEAM_GLSL}
void main(){
  vec2 p = vW.xy;
  vec3 c = interiorL(p);
  // glass counter glow, pools under pendant lights, darker corners
  float counter = exp(-pow((p.y - 0.92)/0.09, 2.0));
  float pools = 0.0;
  for (int i = 0; i < 4; i++) {
    float x0 = -1.65 + float(i)*1.1;
    pools += exp(-pow((p.x - x0)/(0.18 + 0.12*clamp(2.6 - p.y, 0.0, 2.0)), 2.0))*smoothstep(0.2, 2.2, p.y + 0.3)*0.5;
  }
  c *= 0.3 + 0.75*counter + pools*0.6;
  c *= 1.0 - 0.6*smoothstep(1.4, 2.6, abs(p.x));
  c *= 0.9 + 0.2*vnoise2(p*3.0);
  gl_FragColor = vec4(c, 1.0);
}`;

const INFLOOR_FRAG = /* glsl */ `
precision highp float; varying vec3 vW;
${NOISE}
${BEAM_GLSL}
void main(){
  float k = smoothstep(-3.2, 0.0, vW.z);
  vec3 c = vec3(1.0, 0.62, 0.27)*uLevel*mix(0.55, 0.28, k)*(0.8 + 0.2*vnoise2(vW.xz*4.0));
  gl_FragColor = vec4(c, 1.0);
}`;

/* plaster / stone front around the opening, lit only by what spills from the shop */
const WALL_FRAG = /* glsl */ `
precision highp float; varying vec3 vW; varying vec3 vN;
${NOISE}
${BEAM_GLSL}
void main(){
  vec3 P = vW;
  float tex = 0.6 + 0.8*fbm2(P.xy*vec2(3.0, 5.0), 4);
  float blocks = smoothstep(0.0, 0.015, abs(fract(P.y/0.42) - 0.5) - 0.485);
  vec3 alb = vec3(0.05, 0.045, 0.04)*tex*(1.0 - 0.5*blocks);
  float open = clamp(uOpenH/${DOOR_H.toFixed(2)}, 0.0, 1.0);
  // bounce from the lit street: strongest low and near the opening
  float side = max(abs(P.x) - DOOR_HW, 0.0);
  float bounce = uLevel*open*0.55*exp(-P.y*0.9)*exp(-side*0.9);
  // jambs (facing sideways, inside the opening): grazing light from the shop below the shutter edge
  float jamb = step(0.5, abs(vN.x))*smoothstep(uOpenH + 0.05, uOpenH - 0.05, P.y)*uLevel*2.2*smoothstep(-0.32, 0.0, -P.z);
  vec3 c = alb*(bounce + jamb)*vec3(1.0, 0.7, 0.36);
  c += alb*0.01;
  gl_FragColor = vec4(c, 1.0);
}`;

/* light in the air: march the beam volume between the opening and the camera */
const VOLUME_FRAG = /* glsl */ `
precision highp float; varying vec3 vW;
${NOISE}
${BEAM_GLSL}
uniform vec3 uBoxMin, uBoxMax; uniform float uDensity;
void main(){
  vec3 ro = cameraPosition; vec3 rd = normalize(vW - ro);
  vec3 t0 = (uBoxMin - ro)/rd, t1 = (uBoxMax - ro)/rd;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  float tin = max(max(max(tmin.x, tmin.y), tmin.z), 0.0);
  float tout = length(vW - ro);
  if (tout <= tin) discard;
  const int N = 30;
  float dt = (tout - tin)/float(N);
  float t = tin + dt*hash12(gl_FragCoord.xy + uTime);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 P = ro + rd*t;
    vec2 X;
    float I = beamI(P, X);
    if (I > 0.0005) {
      float sh = fbm2(X*vec2(2.6, 0.8) + vec2(0.0, uTime*0.015), 3);
      float shaft = 0.15 + 1.4*sh*sh;
      float haze = 0.6 + 0.4*vnoise3(P*1.3 + vec3(0.0, uTime*0.05, 0.0));
      // forward scattering toward the camera
      float ph = 0.5 + 0.9*pow(max(dot(normalize(P - uSrc), -rd), 0.0), 4.0);
      acc += I*shaft*haze*ph;
    }
    t += dt;
  }
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.4)*acc*dt*uDensity, 1.0);
}`;

/* roller shutter: corrugated slats, faint leaks of gold through the seams */
const slatProfile = (y: number) => {
  const P = 0.082; // slat pitch
  const u = ((y % P) + P) % P / P;
  return 0.011 * Math.sin(u * Math.PI) - 0.004 * Math.sin(u * Math.PI * 2);
};
const shutterGeometry = () => {
  const g = new THREE.PlaneGeometry(DOOR_HW * 2 + 0.04, DOOR_H + 0.12, 1, 420);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, slatProfile(p.getY(i) + (DOOR_H + 0.12) / 2));
  g.translate(0, (DOOR_H + 0.12) / 2, 0); // origin at bottom edge
  g.computeVertexNormals();
  return g;
};

const factory: StageFactory = async ({gl, width, height}) => {
  gl.localClippingEnabled = true;
  const post = new Post(gl, width, height, {samples: 4});
  const env = await makeStudioEnv(gl, {hdrIntensity: 0.05, tint: '#ffe0b0'});
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const cam = perspective(44, 0.1, 120);

  const uniforms = {
    uSrc: {value: SRC.clone()},
    uOpenH: {value: 0},
    uLevel: {value: 0},
    uTime: {value: 0},
  };
  const sm = (frag: string, extra: Record<string, THREE.IUniform> = {}, o: Partial<THREE.ShaderMaterialParameters> = {}) =>
    new THREE.ShaderMaterial({vertexShader: W_VERT, fragmentShader: frag, uniforms: {...uniforms, ...extra}, ...o});

  // street
  const street = new THREE.Mesh(new THREE.PlaneGeometry(30, 40).rotateX(-Math.PI / 2).translate(0, 0, 20), sm(STREET_FRAG));
  scene.add(street);
  // shop interior
  const back = new THREE.Mesh(new THREE.PlaneGeometry(7, 5).translate(0, 2.3, -3.4), sm(INTERIOR_FRAG));
  const infloor = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.4).rotateX(-Math.PI / 2).translate(0, 0, -1.7), sm(INFLOOR_FRAG));
  scene.add(back, infloor);

  // wall with the opening, and the jambs
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-12, 0).lineTo(12, 0).lineTo(12, 12).lineTo(-12, 12).lineTo(-12, 0);
  const hole = new THREE.Path();
  hole.moveTo(-DOOR_HW, 0).lineTo(-DOOR_HW, DOOR_H).lineTo(DOOR_HW, DOOR_H).lineTo(DOOR_HW, 0).lineTo(-DOOR_HW, 0);
  wallShape.holes.push(hole);
  const wallMat = sm(WALL_FRAG);
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(wallShape), wallMat);
  scene.add(wall);
  for (const sgn of [-1, 1]) {
    const j = new THREE.Mesh(new THREE.PlaneGeometry(0.32, DOOR_H), wallMat);
    j.rotation.y = -sgn * Math.PI / 2;
    j.position.set(sgn * DOOR_HW, DOOR_H / 2, -0.16);
    scene.add(j);
  }
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_HW * 2, 0.32).rotateX(Math.PI / 2).translate(0, DOOR_H, -0.16), wallMat);
  scene.add(lintel);

  // shutter housing
  const metal = new THREE.MeshStandardMaterial({color: 0x24211e, metalness: 0.7, roughness: 0.5, envMap: env, envMapIntensity: 0.5});
  const housing = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HW * 2 + 0.12, 0.42, 0.36), metal);
  housing.position.set(0, DOOR_H + 0.21, 0.12);
  scene.add(housing);

  // shutter
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x3a3632,
    metalness: 0.75,
    roughness: 0.42,
    envMap: env,
    envMapIntensity: 0.6,
    clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, -1, 0), DOOR_H)],
  });
  const leak = {value: 0};
  shutterMat.onBeforeCompile = (sh) => {
    sh.uniforms.uLeak = leak;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLy = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLy; uniform float uLeak;\n${NOISE}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float u = fract(vLy/0.082);
          float seam = smoothstep(0.035, 0.0, min(u, 1.0 - u));
          totalEmissiveRadiance += vec3(1.0, 0.66, 0.3)*seam*uLeak*(0.5 + 0.5*vnoise2(vec2(gl_FragCoord.x*0.01, vLy*3.0)));
          // grime
          diffuseColor.rgb *= 0.7 + 0.5*vnoise2(vec2(vLy*9.0, gl_FragCoord.x*0.004));
        }`,
      );
  };
  const shutter = new THREE.Mesh(shutterGeometry(), shutterMat);
  shutter.position.set(0, 0, -0.06);
  scene.add(shutter);
  // bottom bar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HW * 2 + 0.04, 0.05, 0.05), metal);
  scene.add(bar);

  // the street at night: one faint, far sodium-warm lamp catching the shutter ribs
  const lamp = new THREE.SpotLight(0xffc890, 0.9, 0, 0.5, 1, 0);
  lamp.position.set(-7, 6.5, 9);
  lamp.target.position.set(0, 1.2, 0);
  scene.add(lamp, lamp.target);
  // light from inside, for the shutter's bottom edge and the housing underside
  const inner = new THREE.PointLight(0xffb466, 0, 0, 2);
  inner.position.copy(SRC);
  scene.add(inner);

  // volume
  const boxMin = new THREE.Vector3(-3.2, 0.002, 0.01);
  const boxMax = new THREE.Vector3(3.4, 3.2, 7.0);
  const vol = new THREE.Mesh(
    new THREE.BoxGeometry(boxMax.x - boxMin.x, boxMax.y - boxMin.y, boxMax.z - boxMin.z).translate(
      (boxMin.x + boxMax.x) / 2,
      (boxMin.y + boxMax.y) / 2,
      (boxMin.z + boxMax.z) / 2,
    ),
    sm(VOLUME_FRAG, {uBoxMin: {value: boxMin}, uBoxMax: {value: boxMax}, uDensity: {value: 0.034}}, {
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  vol.renderOrder = 10;
  scene.add(vol);

  // dust
  const rnd = mulberry32(7007);
  const motes = Array.from({length: 1100}, () => ({
    x: lerp(-2.6, 2.6, rnd()),
    y: lerp(0.02, 3.0, rnd()),
    z: lerp(0.05, 6.0, rnd() ** 1.4),
    ph: rnd() * Math.PI * 2,
    sp: 0.4 + rnd() * 0.8,
    size: 1.2 + rnd() * 2.6,
    tw: rnd(),
  }));
  const pts = new GlintPoints(1200, height / 1920);
  // jewellery catching the shop lights behind the glass (left soft by the lens)
  const shine = new GlintPoints(160, height / 1920);
  const shineDefs = Array.from({length: 140}, () => ({
    x: lerp(-1.25, 1.25, rnd()),
    y: rnd() < 0.7 ? lerp(0.86, 1.02, rnd()) : lerp(1.3, 2.1, rnd()),
    z: lerp(-2.9, -1.6, rnd()),
    ph: rnd() * Math.PI * 2,
    f: 0.6 + rnd() * 2.2,
    k: 0.4 + rnd() * rnd() * 2.4,
  }));
  scene.add(shine.points);
  pts.points.renderOrder = 11;
  scene.add(pts.points);
  const tmp = new THREE.Vector3();
  const lightScreen = new THREE.Vector3();

  return {
    render(frame) {
      const t = absT('s7', frame);
      const openH = openHeight(t);
      const level = lightLevel(t);
      uniforms.uOpenH.value = openH;
      uniforms.uLevel.value = level;
      uniforms.uTime.value = t;
      shutter.position.y = openH;
      bar.position.set(0, openH + 0.02, -0.04);
      bar.visible = openH < DOOR_H - 0.01;
      const open = clamp(openH / DOOR_H);
      leak.value = 0.55 * (1 - smoothstep(0.0, 0.25, open)) * level;
      inner.intensity = 2.5 * level * smoothstep(0, 0.05, open);

      // camera: a slow, weighted walk toward the light
      const u = easeInOutSine(invLerp(CUES.s7FadeIn[0], SCENES.s8.from / VIDEO.fps, t));
      cam.position.set(lerp(0.22, 0.0, u), lerp(1.5, 1.38, u), lerp(12.6, 10.2, u));
      cam.lookAt(0, lerp(1.52, 1.46, u), 0);
      cam.updateMatrixWorld();

      // dust in the light
      pts.begin();
      for (const m of motes) {
        const x = m.x + 0.08 * Math.sin(t * 0.21 * m.sp + m.ph);
        const y = m.y + 0.06 * Math.sin(t * 0.17 * m.sp + m.ph * 1.7) + 0.02 * (t - 46);
        const z = m.z + 0.06 * Math.cos(t * 0.13 * m.sp + m.ph);
        tmp.set(x, y, z);
        const I = beamJS(tmp, openH, level);
        if (I < 0.002) continue;
        const tw = 0.6 + 0.4 * Math.sin(t * (1.5 + m.tw * 3) + m.ph);
        const k = I * tw * 1.4;
        pts.push(x, y, z, k, k * 0.74, k * 0.42, m.size);
      }
      pts.end();
      shine.begin();
      for (const g of shineDefs) {
        const tw = Math.max(0, Math.sin(t * g.f + g.ph)) ** 6;
        const k = level * g.k * (0.25 + 1.6 * tw);
        shine.push(g.x, g.y, g.z, k * 2.2, k * 1.5, k * 0.7, 3.2);
      }
      shine.end();
      const focus = cam.position.distanceTo(new THREE.Vector3(0, 1.2, 1.2));
      pts.setDof(focus, 9, 22);
      shine.setDof(focus, 16, 26);

      lightScreen.set(SRC.x, Math.min(openH, 1.4) * 0.7, 0).project(cam);
      const hit = Math.exp(-Math.max(0, t - CUES.finalHit) * 1.6) * smoothstep(CUES.finalHit - 0.05, CUES.finalHit + 0.1, t);
      post.render(scene, cam, {
        time: t,
        exposure: 1.0 + 0.2 * hit,
        bloom: 0.24 + 0.14 * hit,
        bloomThreshold: 1.1,
        flare: 0.14,
        flareThreshold: 3.2,
        dof: {focus, aperture: 14, maxBlur: 20},
        godrays: {pos: [lightScreen.x * 0.5 + 0.5, lightScreen.y * 0.5 + 0.5], strength: 0.3 * smoothstep(0.05, 0.6, open), decay: 0.965, length: 0.6},
        contrast: 1.1,
      });
    },
    dispose() {
      post.dispose();
    },
  };
};

export const S7Opening: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  if (assets.shutter) {
    const dur = SCENES.s7.to - SCENES.s7.from;
    return (
      <AbsoluteFill>
        <GradedVideo info={assets.shutter} startSec={FOOTAGE.shutterStart} rate={FOOTAGE.shutterRate} durationInFrames={dur} />
      </AbsoluteFill>
    );
  }
  return <GLStage factory={f} assets={assets} />;
};

