import * as THREE from 'three';

/**
 * CPU-driven point sprites (filings, gold dust, title particles). Each point
 * has a world position, an HDR colour and a size in px; points out of the
 * focal plane grow into soft discs (DOF) and dim to conserve energy.
 */
const VERT = /* glsl */ `
attribute vec4 aCol; // rgb HDR, a = base size px
uniform float uPx, uFocus, uAperture, uMaxCoc;
varying vec3 vColor; varying float vSharp; varying float vAlpha;
void main(){
  vec4 mv = modelViewMatrix*vec4(position,1.0);
  gl_Position = projectionMatrix*mv;
  float z = -mv.z;
  float coc = min(uAperture*abs(1.0 - uFocus/max(z,1e-3)), uMaxCoc);
  float size = aCol.a + coc;
  gl_PointSize = size*uPx;
  vAlpha = pow(aCol.a/size, 1.6);
  vSharp = clamp(1.0 - coc/2.0, 0.0, 1.0);
  vColor = aCol.rgb;
}`;
const FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor; varying float vSharp; varying float vAlpha;
void main(){
  vec2 p = gl_PointCoord*2.0-1.0; float r = length(p);
  if (r > 1.0) discard;
  float core = exp(-r*r*7.0);
  float disc = 1.0 - smoothstep(0.7, 1.0, r);
  float a = mix(disc*0.8, core, vSharp);
  gl_FragColor = vec4(vColor*a*vAlpha, 1.0);
}`;

export class GlintPoints {
  readonly points: THREE.Points;
  readonly material: THREE.ShaderMaterial;
  private pos: Float32Array;
  private col: Float32Array;
  private geo: THREE.BufferGeometry;
  n = 0;
  constructor(
    readonly max: number,
    pxScale: number,
    opts: {depthTest?: boolean} = {},
  ) {
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {uPx: {value: pxScale}, uFocus: {value: 10}, uAperture: {value: 0}, uMaxCoc: {value: 30}},
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: opts.depthTest ?? true,
      transparent: true,
    });
    this.points = new THREE.Points(this.geo, this.material);
    this.points.frustumCulled = false;
  }
  begin() {
    this.n = 0;
  }
  push(x: number, y: number, z: number, r: number, g: number, b: number, size: number) {
    if (this.n >= this.max) return;
    this.pos.set([x, y, z], this.n * 3);
    this.col.set([r, g, b, size], this.n * 4);
    this.n++;
  }
  end() {
    this.geo.setDrawRange(0, this.n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aCol.needsUpdate = true;
  }
  setDof(focus: number, aperture: number, maxCoc = 30) {
    this.material.uniforms.uFocus.value = focus;
    this.material.uniforms.uAperture.value = aperture;
    this.material.uniforms.uMaxCoc.value = maxCoc;
  }
}
