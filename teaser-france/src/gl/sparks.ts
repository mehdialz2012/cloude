import * as THREE from 'three';
import {mulberry32} from '../lib/anim';

/**
 * Deterministic spark streaks: camera-facing quads stretched between a head
 * and a tail position (motion blur), HDR colour from a cooling blackbody ramp.
 * Positions are evaluated analytically from (birth time, p0, v0), so any frame
 * can be rendered in isolation.
 */
const VERT = /* glsl */ `
attribute vec3 aHead; attribute vec3 aTail; attribute vec4 aCol; // rgb HDR, a = width px
uniform vec2 uRes;
varying vec2 vQ; varying vec3 vCol;
void main(){
  vec4 h = projectionMatrix*viewMatrix*vec4(aHead,1.0);
  vec4 t = projectionMatrix*viewMatrix*vec4(aTail,1.0);
  vec2 hs = h.xy/h.w*uRes*0.5; vec2 ts = t.xy/t.w*uRes*0.5;
  vec2 d = hs - ts; float len = length(d);
  vec2 dir = len > 1e-3 ? d/len : vec2(0.0,1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float w = aCol.a;
  // position.x in [0,1] along tail->head, position.y in [-1,1] across
  vec2 p = mix(ts - dir*w, hs + dir*w, position.x) + nrm*position.y*w;
  float z = mix(t.z/t.w, h.z/h.w, position.x);
  gl_Position = vec4(p/(uRes*0.5), z, 1.0);
  vQ = vec2(position.x, position.y);
  // energy conservation: longer streaks are dimmer per pixel
  vCol = aCol.rgb * clamp((2.0*w)/(len + 2.0*w), 0.08, 1.0);
}`;
const FRAG = /* glsl */ `
precision highp float;
varying vec2 vQ; varying vec3 vCol;
void main(){
  float a = exp(-vQ.y*vQ.y*3.5) * smoothstep(0.0, 0.25, vQ.x) * (0.55 + 0.45*vQ.x);
  gl_FragColor = vec4(vCol*a, 1.0);
}`;

/** Cooling colour: hot white-gold -> orange -> deep red -> black. temp 1..0 */
export const emberColor = (temp: number, out = new THREE.Color()) => {
  const t = Math.max(0, Math.min(1, temp));
  const r = Math.min(1, t * 3.0);
  const g = Math.max(0, Math.min(1, t * 1.9 - 0.45));
  const b = Math.max(0, Math.min(1, t * 2.5 - 1.7));
  return out.setRGB(r, g * 0.6, b * 0.3);
};

export type SparkDef = {born: number; life: number; p0: THREE.Vector3; v0: THREE.Vector3; size: number; heat: number};

export class Sparks {
  readonly mesh: THREE.Mesh;
  private head: Float32Array;
  private tail: Float32Array;
  private col: Float32Array;
  private geo: THREE.InstancedBufferGeometry;
  constructor(
    readonly max: number,
    width: number,
    height: number,
  ) {
    const base = new THREE.PlaneGeometry(1, 2, 1, 1);
    base.translate(0.5, 0, 0);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.head = new Float32Array(max * 3);
    this.tail = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.geo.setAttribute('aHead', new THREE.InstancedBufferAttribute(this.head, 3));
    this.geo.setAttribute('aTail', new THREE.InstancedBufferAttribute(this.tail, 3));
    this.geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(this.col, 4));
    this.geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {uRes: {value: new THREE.Vector2(width, height)}},
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        transparent: true,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /**
   * Evaluate all sparks at time t. gravity in units/s², drag per second,
   * shutter = streak length in seconds, timeScale = slow-motion factor.
   */
  update(defs: SparkDef[], t: number, o: {gravity: number; drag: number; shutter: number; timeScale: number; intensity: number}) {
    let n = 0;
    const c = new THREE.Color();
    const pos = (d: SparkDef, age: number, out: THREE.Vector3) => {
      const a = age * o.timeScale;
      const k = o.drag > 0 ? (1 - Math.exp(-o.drag * a)) / o.drag : a;
      out.copy(d.p0).addScaledVector(d.v0, k);
      out.y -= 0.5 * o.gravity * a * a;
      return out;
    };
    const ph = new THREE.Vector3();
    const pt = new THREE.Vector3();
    for (const d of defs) {
      const age = t - d.born;
      if (age < 0 || age > d.life || n >= this.max) continue;
      pos(d, age, ph);
      pos(d, Math.max(0, age - o.shutter), pt);
      const temp = d.heat * (1 - age / d.life);
      emberColor(temp, c);
      const fade = Math.min(1, (d.life - age) / (d.life * 0.25));
      const I = o.intensity * fade * (0.25 + temp * temp * 1.6);
      this.head.set([ph.x, ph.y, ph.z], n * 3);
      this.tail.set([pt.x, pt.y, pt.z], n * 3);
      this.col.set([c.r * I, c.g * I, c.b * I, d.size], n * 4);
      n++;
    }
    this.geo.instanceCount = n;
    (this.geo.getAttribute('aHead') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aTail') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aCol') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }
}

/** Build a deterministic burst/stream of spark definitions. */
export const makeSparks = (
  seed: number,
  count: number,
  f: (rnd: () => number, i: number) => SparkDef,
): SparkDef[] => {
  const rnd = mulberry32(seed);
  return Array.from({length: count}, (_, i) => f(rnd, i));
};
