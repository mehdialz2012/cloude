import React from 'react';
import {AbsoluteFill} from 'remotion';
import * as THREE from 'three';
import {SCENES, VIDEO, type SceneId} from '../config';
import type {AssetManifest} from '../lib/assets';

export type SceneProps = {assets: AssetManifest};

/** Absolute seconds of a scene-local frame. */
export const absT = (id: SceneId, localFrame: number) => (SCENES[id].from + localFrame) / VIDEO.fps;

export const Placeholder: React.FC<{label: string}> = ({label}) => (
  <AbsoluteFill style={{background: '#070605', color: '#444', alignItems: 'center', justifyContent: 'center', fontSize: 40}}>
    {label}
  </AbsoluteFill>
);

export const ASPECT = VIDEO.width / VIDEO.height;

export const perspective = (fov: number, near = 0.1, far = 200) => new THREE.PerspectiveCamera(fov, ASPECT, near, far);

/** Soft round sprite fragment with optional depth-soft test. */
export const SPRITE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor; varying float vAlpha; varying float vSharp;
void main(){
  vec2 p = gl_PointCoord*2.0-1.0; float r = length(p);
  if (r > 1.0) discard;
  float edge = mix(1.0 - smoothstep(0.55, 1.0, r), exp(-r*r*5.0), vSharp);
  // bokeh discs get a faint brighter rim
  float rim = (1.0 - vSharp) * smoothstep(0.7, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r)) * 0.35;
  gl_FragColor = vec4(vColor*(edge + rim)*vAlpha, 1.0);
}`;

export const disposeScene = (o: THREE.Object3D) =>
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
