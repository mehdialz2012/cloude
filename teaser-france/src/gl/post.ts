import * as THREE from 'three';
import {FSQ_VERT, NOISE, TONEMAP} from './glsl';

/**
 * Small, deterministic post pipeline (no external deps):
 *   scene (HDR, MSAA, depth) -> depth of field -> heat haze -> overlay pass
 *   -> bloom + anamorphic streak + god rays -> filmic tone map + grade -> screen
 */
export type PostParams = {
  time: number;
  exposure?: number;
  bloom?: number;
  bloomThreshold?: number;
  flare?: number;
  flareThreshold?: number;
  flareTint?: THREE.ColorRepresentation;
  /** aperture: blur radius in px for objects at infinity; maxBlur clamps it. focus in world units. */
  dof?: {focus: number; aperture: number; maxBlur: number} | null;
  /** Heat haze in a soft ellipse (uv space, y up). */
  haze?: {strength: number; center: [number, number]; radius: [number, number]} | null;
  /** Radial light shafts from a screen position (uv space). */
  godrays?: {pos: [number, number]; strength: number; decay?: number; length?: number} | null;
  saturation?: number;
  contrast?: number;
  /** Warm lift of the blacks, sRGB 0..1. */
  lift?: [number, number, number];
  /** Darkens the whole picture to black (0 = black). */
  fade?: number;
};

const rt = (w: number, h: number, opts: Partial<THREE.RenderTargetOptions> = {}) =>
  new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    ...opts,
  });

const mat = (frag: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending) =>
  new THREE.ShaderMaterial({
    vertexShader: FSQ_VERT,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending,
    transparent: blending !== THREE.NoBlending,
  });

const DOF_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 texel; uniform float focus, aperture, maxBlur, near, far;
${NOISE}
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return (near*far)/((far-near)*d - far); }
float coc(vec2 uv){ float z = -viewZ(uv); return clamp(aperture*abs(1.0 - focus/max(z,1e-4)), 0.0, maxBlur); }
void main(){
  float c0 = coc(vUv);
  vec3 acc = texture2D(tColor, vUv).rgb; float wsum = 1.0; float fg = 0.0;
  float rot = hash12(gl_FragCoord.xy)*6.2831;
  const int N = 112;
  for(int i=0;i<N;i++){
    float r = sqrt((float(i)+hash12(gl_FragCoord.xy + float(i)))/float(N));
    float th = float(i)*2.39996323 + rot;
    float dist = r*maxBlur;
    vec2 uv = vUv + vec2(cos(th), sin(th))*dist*texel;
    float cs = coc(uv);
    float w = clamp(cs - dist + 1.0, 0.0, 1.0);
    w *= mix(1.0, clamp(c0 - dist + 1.5, 0.0, 1.0), step(cs, c0)); // keep sharp regions sharp
    acc += texture2D(tColor, uv).rgb * w; wsum += w;
    fg += w * step(c0 + 2.0, cs);
  }
  float a = max(smoothstep(0.8, 3.0, c0), clamp(fg/wsum*1.6, 0.0, 1.0));
  gl_FragColor = vec4(acc/wsum, a);
}`;

const COMPOSE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDof; uniform float useDof; uniform vec2 dofTexel;
uniform float time; uniform float hazeStrength; uniform vec2 hazeCenter, hazeRadius; uniform float aspect;
${NOISE}
void main(){
  vec2 uv = vUv;
  if (hazeStrength > 0.0){
    vec2 d = (uv - hazeCenter)/hazeRadius; float m = exp(-dot(d,d)*1.6);
    vec2 q = vec2(uv.x*aspect, uv.y)*vec2(9.0, 5.0) - vec2(0.0, time*1.15);
    vec2 off = vec2(fbm2(q, 3) - 0.5, fbm2(q + 7.3, 3) - 0.5);
    uv += off * hazeStrength * m;
  }
  vec3 c = texture2D(tColor, uv).rgb;
  if (useDof > 0.5){
    // tent-filtered upsample of the half-res bokeh (hides gather noise)
    vec4 b = texture2D(tDof, uv)*0.36
      + (texture2D(tDof, uv + dofTexel*vec2( 1.0, 0.5)) + texture2D(tDof, uv + dofTexel*vec2(-1.0,-0.5))
      +  texture2D(tDof, uv + dofTexel*vec2(-0.5, 1.0)) + texture2D(tDof, uv + dofTexel*vec2( 0.5,-1.0)))*0.16;
    c = mix(c, b.rgb, texture2D(tDof, uv).a);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const BRIGHT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform float threshold; uniform vec2 texel;
void main(){
  vec3 c = (texture2D(tSrc, vUv + texel*vec2(-0.5,-0.5)).rgb + texture2D(tSrc, vUv + texel*vec2(0.5,-0.5)).rgb +
            texture2D(tSrc, vUv + texel*vec2(-0.5,0.5)).rgb + texture2D(tSrc, vUv + texel*vec2(0.5,0.5)).rgb)*0.25;
  float l = max(c.r, max(c.g, c.b));
  float knee = threshold*0.5;
  float s = clamp(l - threshold + knee, 0.0, 2.0*knee); s = s*s/(4.0*knee + 1e-4);
  float w = max(s, l - threshold)/max(l, 1e-4);
  gl_FragColor = vec4(c*w, 1.0);
}`;

const BLUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 dir;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb*0.2270270;
  c += texture2D(tSrc, vUv + dir*1.3846154).rgb*0.3162162; c += texture2D(tSrc, vUv - dir*1.3846154).rgb*0.3162162;
  c += texture2D(tSrc, vUv + dir*3.2307692).rgb*0.0702703; c += texture2D(tSrc, vUv - dir*3.2307692).rgb*0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const STREAK_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 dir; uniform float thr;
void main(){
  vec3 acc = vec3(0.0); float ws = 0.0;
  for (int i=-6;i<=6;i++){
    float w = exp(-float(i*i)/18.0);
    vec3 c = texture2D(tSrc, vUv + dir*float(i)).rgb;
    if (thr > 0.0) c = max(c - thr, 0.0);
    acc += c*w; ws += w;
  }
  gl_FragColor = vec4(acc/ws, 1.0);
}`;

const GODRAY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 lightPos; uniform float decay, len;
${NOISE}
void main(){
  vec2 d = (vUv - lightPos)*len/64.0;
  vec2 uv = vUv; float illum = 1.0; vec3 acc = vec3(0.0);
  uv -= d*hash12(gl_FragCoord.xy);
  for(int i=0;i<64;i++){ uv -= d; acc += texture2D(tSrc, uv).rgb*illum; illum *= decay; }
  gl_FragColor = vec4(acc/64.0, 1.0);
}`;

const FINAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tHdr, tB1, tB2, tB3, tB4, tFlare, tRays;
uniform float bloom, flare, rays, exposure, saturation, contrast, fade, time;
uniform vec3 flareTint, lift;
${NOISE}
${TONEMAP}
void main(){
  vec3 c = texture2D(tHdr, vUv).rgb;
  vec3 b = texture2D(tB1, vUv).rgb*0.40 + texture2D(tB2, vUv).rgb*0.30 + texture2D(tB3, vUv).rgb*0.20 + texture2D(tB4, vUv).rgb*0.18;
  c += b*bloom;
  vec3 f = texture2D(tFlare, vUv).rgb; float fl = dot(f, vec3(0.3333));
  c += flareTint*fl*flare;
  c += texture2D(tRays, vUv).rgb*rays;
  c *= exposure;
  c = acesFitted(c);
  float L = dot(c, vec3(0.2126,0.7152,0.0722));
  c = mix(vec3(L), c, saturation);
  c = linearToSRGB(c);
  c = clamp((c - 0.5)*contrast + 0.5 + (contrast-1.0)*0.06, 0.0, 1.0);
  c = lift + c*(1.0 - lift);
  c *= fade;
  c += (hash12(gl_FragCoord.xy + fract(time*7.31)*1000.0) - 0.5)/255.0*fade;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  readonly W: number;
  readonly H: number;
  readonly sceneRT: THREE.WebGLRenderTarget;
  readonly hdrRT: THREE.WebGLRenderTarget;
  private dofRT: THREE.WebGLRenderTarget;
  private brightRT: THREE.WebGLRenderTarget;
  private bl: THREE.WebGLRenderTarget[][];
  private flareA: THREE.WebGLRenderTarget;
  private flareB: THREE.WebGLRenderTarget;
  private raysRT: THREE.WebGLRenderTarget;
  private black: THREE.Texture;
  private quad: THREE.Mesh;
  private qscene = new THREE.Scene();
  private qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mDof: THREE.ShaderMaterial;
  private mCompose: THREE.ShaderMaterial;
  private mBright: THREE.ShaderMaterial;
  private mBlur: THREE.ShaderMaterial;
  private mStreak: THREE.ShaderMaterial;
  private mRays: THREE.ShaderMaterial;
  private mFinal: THREE.ShaderMaterial;

  constructor(
    private gl: THREE.WebGLRenderer,
    width: number,
    height: number,
    opts: {samples?: number} = {},
  ) {
    this.W = width;
    this.H = height;
    const depthTexture = new THREE.DepthTexture(width, height);
    depthTexture.type = THREE.FloatType;
    this.sceneRT = rt(width, height, {depthBuffer: true, depthTexture, samples: opts.samples ?? 4});
    this.hdrRT = rt(width, height);
    this.dofRT = rt(width / 2, height / 2);
    this.brightRT = rt(width / 2, height / 2);
    const lv = [4, 8, 16, 32];
    this.bl = lv.map((d) => [rt(width / d, height / d), rt(width / d, height / d)]);
    this.flareA = rt(width / 4, height / 16);
    this.flareB = rt(width / 4, height / 16);
    this.raysRT = rt(width / 4, height / 4);
    const data = new Uint8Array([0, 0, 0, 255]);
    this.black = new THREE.DataTexture(data, 1, 1);
    this.black.needsUpdate = true;

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qscene.add(this.quad);

    this.mDof = mat(DOF_FRAG, {
      tColor: {value: null},
      tDepth: {value: null},
      texel: {value: new THREE.Vector2(1 / width, 1 / height)},
      focus: {value: 10},
      aperture: {value: 0},
      maxBlur: {value: 20},
      near: {value: 0.1},
      far: {value: 100},
    });
    this.mCompose = mat(COMPOSE_FRAG, {
      tColor: {value: null},
      tDof: {value: null},
      useDof: {value: 0},
      time: {value: 0},
      hazeStrength: {value: 0},
      hazeCenter: {value: new THREE.Vector2(0.5, 0.5)},
      hazeRadius: {value: new THREE.Vector2(0.2, 0.2)},
      aspect: {value: width / height},
      dofTexel: {value: new THREE.Vector2(2 / width, 2 / height)},
    });
    this.mBright = mat(BRIGHT_FRAG, {
      tSrc: {value: null},
      threshold: {value: 1},
      texel: {value: new THREE.Vector2(1 / width, 1 / height)},
    });
    this.mBlur = mat(BLUR_FRAG, {tSrc: {value: null}, dir: {value: new THREE.Vector2()}});
    this.mStreak = mat(STREAK_FRAG, {tSrc: {value: null}, dir: {value: new THREE.Vector2()}, thr: {value: 0}});
    this.mRays = mat(GODRAY_FRAG, {
      tSrc: {value: null},
      lightPos: {value: new THREE.Vector2(0.5, 0.5)},
      decay: {value: 0.97},
      len: {value: 0.6},
    });
    this.mFinal = mat(FINAL_FRAG, {
      tHdr: {value: null},
      tB1: {value: null},
      tB2: {value: null},
      tB3: {value: null},
      tB4: {value: null},
      tFlare: {value: null},
      tRays: {value: this.black},
      bloom: {value: 0.3},
      flare: {value: 0.2},
      rays: {value: 0},
      exposure: {value: 1},
      saturation: {value: 1},
      contrast: {value: 1.05},
      fade: {value: 1},
      time: {value: 0},
      flareTint: {value: new THREE.Color('#ffc878')},
      lift: {value: new THREE.Vector3(0.018, 0.014, 0.01)},
    });
  }

  private pass(m: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.gl.setRenderTarget(target);
    this.gl.render(this.qscene, this.qcam);
  }

  /** Renders `scene` through the whole chain to the canvas. `overlay` is drawn after DOF (sharp particles etc.). */
  render(scene: THREE.Scene, camera: THREE.Camera, p: PostParams, overlay?: {scene: THREE.Scene; camera: THREE.Camera}) {
    const gl = this.gl;
    gl.autoClear = true;
    gl.setRenderTarget(this.sceneRT);
    gl.clear();
    gl.render(scene, camera);

    const useDof = !!p.dof && p.dof.aperture > 0.01;
    if (useDof && p.dof) {
      const cam = camera as THREE.PerspectiveCamera;
      const u = this.mDof.uniforms;
      u.tColor.value = this.sceneRT.texture;
      u.tDepth.value = this.sceneRT.depthTexture;
      u.focus.value = p.dof.focus;
      u.aperture.value = p.dof.aperture;
      u.maxBlur.value = p.dof.maxBlur;
      u.near.value = cam.near;
      u.far.value = cam.far;
      this.pass(this.mDof, this.dofRT);
    }
    const cu = this.mCompose.uniforms;
    cu.tColor.value = this.sceneRT.texture;
    cu.tDof.value = this.dofRT.texture;
    cu.useDof.value = useDof ? 1 : 0;
    cu.time.value = p.time;
    cu.hazeStrength.value = p.haze?.strength ?? 0;
    if (p.haze) {
      cu.hazeCenter.value.set(...p.haze.center);
      cu.hazeRadius.value.set(...p.haze.radius);
    }
    this.pass(this.mCompose, this.hdrRT);

    if (overlay) {
      gl.autoClear = false;
      gl.setRenderTarget(this.hdrRT);
      gl.render(overlay.scene, overlay.camera);
      gl.autoClear = true;
    }

    // Bright pass (half res)
    this.mBright.uniforms.tSrc.value = this.hdrRT.texture;
    this.mBright.uniforms.threshold.value = p.bloomThreshold ?? 1.0;
    this.mBright.uniforms.texel.value.set(1 / this.W, 1 / this.H);
    this.pass(this.mBright, this.brightRT);

    // Bloom pyramid
    let src: THREE.Texture = this.brightRT.texture;
    for (const [a, b] of this.bl) {
      this.mBlur.uniforms.tSrc.value = src;
      this.mBlur.uniforms.dir.value.set(1 / a.width, 0);
      this.pass(this.mBlur, a);
      this.mBlur.uniforms.tSrc.value = a.texture;
      this.mBlur.uniforms.dir.value.set(0, 1 / a.height);
      this.pass(this.mBlur, b);
      src = b.texture;
    }

    // Anamorphic streak: squash vertically, smear horizontally (only the hottest highlights)
    const fw = this.flareA.width;
    const flareThr = p.flareThreshold ?? 2.2;
    this.mStreak.uniforms.tSrc.value = this.brightRT.texture;
    this.mStreak.uniforms.dir.value.set(1 / fw, 0);
    this.mStreak.uniforms.thr.value = Math.max(0.0001, flareThr - (p.bloomThreshold ?? 1));
    this.pass(this.mStreak, this.flareA);
    let fa = this.flareA;
    let fb = this.flareB;
    for (const s of [3, 9, 24]) {
      this.mStreak.uniforms.tSrc.value = fa.texture;
      this.mStreak.uniforms.dir.value.set(s / fw, 0);
      this.mStreak.uniforms.thr.value = 0;
      this.pass(this.mStreak, fb);
      [fa, fb] = [fb, fa];
    }

    let raysTex: THREE.Texture = this.black;
    if (p.godrays && p.godrays.strength > 0) {
      const u = this.mRays.uniforms;
      u.tSrc.value = this.bl[0][1].texture;
      u.lightPos.value.set(...p.godrays.pos);
      u.decay.value = p.godrays.decay ?? 0.975;
      u.len.value = p.godrays.length ?? 0.65;
      this.pass(this.mRays, this.raysRT);
      raysTex = this.raysRT.texture;
    }

    const f = this.mFinal.uniforms;
    f.tHdr.value = this.hdrRT.texture;
    f.tB1.value = this.bl[0][1].texture;
    f.tB2.value = this.bl[1][1].texture;
    f.tB3.value = this.bl[2][1].texture;
    f.tB4.value = this.bl[3][1].texture;
    f.tFlare.value = fa.texture;
    f.tRays.value = raysTex;
    f.bloom.value = p.bloom ?? 0.3;
    f.flare.value = p.flare ?? 0.2;
    f.rays.value = p.godrays?.strength ?? 0;
    f.exposure.value = p.exposure ?? 1;
    f.saturation.value = p.saturation ?? 1;
    f.contrast.value = p.contrast ?? 1.06;
    f.fade.value = p.fade ?? 1;
    f.time.value = p.time;
    if (p.flareTint) f.flareTint.value.set(p.flareTint);
    if (p.lift) f.lift.value.set(...p.lift);
    this.pass(this.mFinal, null);
  }

  dispose() {
    for (const r of [this.sceneRT, this.hdrRT, this.dofRT, this.brightRT, this.flareA, this.flareB, this.raysRT, ...this.bl.flat()])
      r.dispose();
    for (const m of [this.mDof, this.mCompose, this.mBright, this.mBlur, this.mStreak, this.mRays, this.mFinal]) m.dispose();
    this.quad.geometry.dispose();
    this.black.dispose();
  }
}
