import React, {useCallback} from 'react';
import * as THREE from 'three';
import {CUES} from '../config';
import {GLStage, type StageFactory} from '../gl/GLStage';
import {NOISE} from '../gl/glsl';
import {Post} from '../gl/post';
import {easeInOutSine, fbm1, invLerp, smoothstep} from '../lib/anim';
import {absT, disposeScene, perspective, type SceneProps} from './common';

/** Displaced rock wall: a slow push through a narrow crack lit by a flickering torch. */
const WALL_VERT = /* glsl */ `
${NOISE}
uniform float uSide;
varying vec3 vW; varying vec3 vN; varying vec2 vYZ;
float halfW(float y, float z){ return 0.19 + 0.07*vnoise2(vec2(z*0.21, 3.1)) + 0.025*sin(y*0.8 + z*0.3); }
float disp(float y, float z){
  vec3 q = vec3(y*1.05, z*0.32, uSide*7.3);
  float d = fbm3(q, 5)*0.62 + ridge3(q*1.7 + 4.0, 3)*0.12;
  // blocky fractures: quantised noise terraces
  float blk = fbm3(q*vec3(1.6, 1.0, 1.0) + 2.0, 2);
  d += (floor(blk*5.0)/5.0 - 0.4)*0.22;
  // horizontal strata ledges
  d += 0.05*sin(y*6.0 + fbm3(q*0.7, 2)*6.0);
  return (d - 0.33)*0.42;
}
vec3 P(float y, float z){ return vec3(uSide*max(halfW(y,z) + disp(y,z), 0.085), y, z); }
void main(){
  float z = position.x; float y = position.y;
  vec3 p = P(y, z);
  float e = 0.03;
  vec3 dy = P(y+e, z) - p; vec3 dz = P(y, z+e) - p;
  vec3 n = normalize(cross(dz, dy)) * uSide;
  vW = p; vN = n; vYZ = vec2(y, z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const WALL_FRAG = /* glsl */ `
precision highp float;
${NOISE}
uniform float uSide, uTime, uTorch, uVein;
uniform vec3 uTorchPos, uCam;
varying vec3 vW; varying vec3 vN; varying vec2 vYZ;
float bump(vec3 p){ vec3 a = p*vec3(9.0, 9.0, 3.2); return fbm3(a, 4)*0.6 + ridge3(a*0.6, 2)*0.35 + vnoise3(p*vec3(40.0,40.0,14.0))*0.10; }
void main(){
  vec3 p = vW;
  // detail normal from a bump field
  float e = 0.004;
  float b0 = bump(p);
  vec3 g = vec3(bump(p+vec3(e,0,0))-b0, bump(p+vec3(0,e,0))-b0, bump(p+vec3(0,0,e))-b0)/e;
  vec3 N = normalize(vN - (g - dot(g, vN)*vN)*0.03);
  vec3 V = normalize(uCam - p);
  vec3 Lv = uTorchPos - p; float d2 = dot(Lv,Lv); vec3 L = Lv*inversesqrt(d2);
  float att = uTorch/(1.0 + d2*1.1);
  float ndl = max(dot(N, L), 0.0);
  // rock albedo: dark, warm grey with strata and mineral variation
  float strata = 0.5 + 0.5*sin(p.y*9.0 + fbm3(p*1.3, 3)*7.0);
  float tone = fbm3(p*2.3 + 9.0, 4);
  vec3 alb = mix(vec3(0.050,0.044,0.038), vec3(0.135,0.118,0.098), tone) * (0.8 + 0.35*strata);
  // wet sheen
  float wet = smoothstep(0.45, 0.7, fbm3(p*vec3(1.5,0.6,1.5) + vec3(0.0,-uTime*0.01,0.0), 3));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(18.0, 90.0, wet)) * mix(0.05, 0.9, wet);
  // gold vein (right wall): thin, branching, metallic glitter
  float vein = 0.0; float sparkle = 0.0;
  if (uSide > 0.0){
    float yc = 0.12 + (vYZ.y - 2.0)*0.42 + 0.14*fbm2(vec2(vYZ.y*2.6, 1.7), 3);
    float w = 0.006 + 0.007*vnoise2(vec2(vYZ.y*5.0, 4.0));
    vein = 1.0 - smoothstep(w*0.45, w, abs(vYZ.x - yc));
    float yb = yc + 0.07 + 0.05*sin(vYZ.y*7.0);
    vein = max(vein, (1.0 - smoothstep(0.0012, 0.003, abs(vYZ.x - yb)))*smoothstep(1.3, 1.7, vYZ.y)*smoothstep(2.7, 2.3, vYZ.y));
    vein *= smoothstep(0.2, 0.5, fbm2(vec2(vYZ.y*3.0, 9.0), 2) + 0.25);
    // glitter: hashed micro-facets
    vec3 cell = floor(p*260.0);
    vec3 r = hash33(cell)*2.0-1.0;
    vec3 Nf = normalize(N + r*0.55);
    float s = pow(max(dot(Nf, H), 0.0), 220.0);
    sparkle = s * step(0.55, hash13(cell+3.1)) * (0.6 + 0.4*sin(uTime*13.0 + hash13(cell)*40.0));
  }
  vec3 gold = vec3(1.0, 0.72, 0.32);
  vec3 torch = vec3(1.0, 0.56, 0.24);
  vec3 col = alb*torch*ndl*att + torch*spec*att*0.6;
  vec3 veinCol = gold*torch*(ndl*0.35 + pow(max(dot(N,H),0.0), 40.0)*2.4)*att + gold*sparkle*att*22.0;
  col = mix(col, veinCol, vein*uVein);
  // faint skylight from the crack opening above
  col += alb*vec3(0.55,0.53,0.5)*0.12*max(N.y*0.5+0.5, 0.0)*smoothstep(-1.0, 2.0, p.y);
  float dist = length(uCam - p);
  col *= exp(-max(dist - 2.2, 0.0)*0.45);
  gl_FragColor = vec4(col, 1.0);
}`;

const DROP_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uTorchPos, uCam; uniform float uTorch;
varying vec3 vW; varying vec3 vN;
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(uCam - vW);
  vec3 L = normalize(uTorchPos - vW); vec3 H = normalize(L+V);
  float fres = pow(1.0 - max(dot(N,V),0.0), 3.0);
  float spec = pow(max(dot(N,H),0.0), 300.0);
  vec3 torch = vec3(1.0, 0.6, 0.3);
  // refracted glow of the torch seen through the drop (caustic on the far side)
  float caus = pow(max(dot(-N, L), 0.0), 6.0);
  vec3 c = torch*(spec*60.0 + fres*0.5 + caus*1.2)*uTorch*0.6 + vec3(0.02,0.018,0.015);
  gl_FragColor = vec4(c, 1.0);
}`;

const factory: StageFactory = ({gl, width, height}) => {
  const post = new Post(gl, width, height, {samples: 4});
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const cam = perspective(38, 0.05, 60);

  const uniforms = {
    uTime: {value: 0},
    uTorch: {value: 1},
    uVein: {value: 1},
    uTorchPos: {value: new THREE.Vector3()},
    uCam: {value: new THREE.Vector3()},
  };
  const geo = new THREE.PlaneGeometry(26, 9, 300, 120);
  geo.translate(-7, 0, 0); // z from -20 .. 6
  for (const side of [-1, 1]) {
    const m = new THREE.ShaderMaterial({
      vertexShader: WALL_VERT,
      fragmentShader: WALL_FRAG,
      uniforms: {...uniforms, uSide: {value: side}},
      side: THREE.DoubleSide,
    });
    const wall = new THREE.Mesh(geo, m);
    wall.frustumCulled = false;
    scene.add(wall);
  }

  const drop = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      vertexShader:
        'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: DROP_FRAG,
      uniforms,
    }),
  );
  scene.add(drop);

  return {
    render(frame) {
      const t = absT('s2', frame);
      const lt = t - 6;
      const k = easeInOutSine(lt / 7);
      cam.position.set(0.02 + 0.05 * Math.sin(lt * 0.4), 0.06 - 0.1 * k, 4.4 - 1.7 * k);
      cam.lookAt(0.03, -0.12, cam.position.z - 3.0);
      cam.updateMatrixWorld();
      // flickering torch, just out of frame (low left, a little ahead)
      const flick = 0.78 + 0.16 * fbm1(t * 7.0, 3) + 0.08 * fbm1(t * 19.0, 5) + 0.06 * Math.sin(t * 2.1);
      const reveal = smoothstep(CUES.veinReveal - 1.2, CUES.veinReveal + 1.0, t);
      uniforms.uTorch.value = flick * (2.1 + 0.9 * reveal) * smoothstep(6.0, 7.2, t);
      uniforms.uTorchPos.value.set(-0.05, -0.72, cam.position.z - 1.9);
      uniforms.uCam.value.copy(cam.position);
      uniforms.uTime.value = t;
      uniforms.uVein.value = 0.35 + 0.65 * reveal;
      // the water drop, extreme slow motion
      const fall = invLerp(CUES.dropDetach, CUES.dropExit, t);
      const zDrop = 4.4 - 1.7 * easeInOutSine((CUES.dropDetach + 1.2 - 6) / 7) - 1.0;
      drop.visible = t > CUES.dropDetach && t < CUES.dropExit;
      drop.position.set(0.1, 0.31 - 0.64 * (0.45 * fall + 0.55 * fall * fall), zDrop);
      const wob = 1.16 + 0.07 * Math.sin(fall * 22) * Math.exp(-fall * 2.5);
      drop.scale.set(0.011 / Math.sqrt(wob), 0.011 * wob, 0.011 / Math.sqrt(wob));
      const focus = drop.visible ? cam.position.distanceTo(drop.position) : 1.45;
      post.render(scene, cam, {
        time: t,
        bloom: 0.32,
        bloomThreshold: 1.0,
        flare: 0.2,
        flareThreshold: 2.5,
        exposure: 1.25,
        contrast: 1.06,
        saturation: 0.92,
        dof: {focus, aperture: 3.5, maxBlur: 10},
      });
    },
    dispose() {
      post.dispose();
      disposeScene(scene);
    },
  };
};

export const S2Depths: React.FC<SceneProps> = ({assets}) => {
  const f = useCallback(factory, []);
  return <GLStage factory={f} assets={assets} />;
};
