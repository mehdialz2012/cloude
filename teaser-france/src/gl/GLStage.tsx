import React, {useLayoutEffect, useRef, useState} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useFrame, useThree} from '@react-three/fiber';
import {cancelRender, useCurrentFrame, useDelayRender} from 'remotion';
import * as THREE from 'three';
import {VIDEO} from '../config';
import type {AssetManifest} from '../lib/assets';

export type StageContext = {
  gl: THREE.WebGLRenderer;
  width: number;
  height: number;
  assets: AssetManifest;
};
export interface StageScene {
  /** Draws the given scene-local frame. Must be a pure function of `frame`. */
  render(frame: number): void;
  dispose?(): void;
}
export type StageFactory = (ctx: StageContext) => StageScene | Promise<StageScene>;

const Driver: React.FC<{
  factory: StageFactory;
  frameRef: React.MutableRefObject<number>;
  assets: AssetManifest;
}> = ({factory, frameRef, assets}) => {
  const {gl} = useThree();
  const [scene, setScene] = useState<StageScene | null>(null);
  const {delayRender, continueRender} = useDelayRender();
  const setupHandle = useRef<number | null>(null);

  useLayoutEffect(() => {
    setupHandle.current = delayRender('Setting up GL scene', {timeoutInMilliseconds: 600000});
    let disposed = false;
    let made: StageScene | null = null;
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.toneMapping = THREE.NoToneMapping;
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    Promise.resolve(factory({gl, width: size.x, height: size.y, assets}))
      .then((s) => {
        if (disposed) {
          s.dispose?.();
          return;
        }
        made = s;
        setScene(s);
      })
      .catch((e) => cancelRender(e));
    return () => {
      disposed = true;
      made?.dispose?.();
      if (setupHandle.current !== null) continueRender(setupHandle.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once ready, draw the current frame immediately (advance() may already have run).
  useLayoutEffect(() => {
    if (!scene) return;
    scene.render(frameRef.current);
    if (setupHandle.current !== null) {
      continueRender(setupHandle.current);
      setupHandle.current = null;
    }
  }, [scene, frameRef, continueRender]);

  useFrame(() => {
    if (scene) scene.render(frameRef.current);
  }, 1);
  return null;
};

/**
 * A WebGL layer for one scene, hosted by @remotion/three's <ThreeCanvas>.
 * The scene is written imperatively with three.js and is driven frame-by-frame
 * (deterministic: everything is a function of the frame number).
 */
export const GLStage: React.FC<{factory: StageFactory; assets: AssetManifest; scale?: number; style?: React.CSSProperties}> = ({
  factory,
  assets,
  scale = 1,
  style,
}) => {
  const frame = useCurrentFrame();
  const frameRef = useRef(frame);
  frameRef.current = frame;
  return (
    <ThreeCanvas
      width={VIDEO.width}
      height={VIDEO.height}
      dpr={scale}
      linear
      flat
      style={{position: 'absolute', inset: 0, ...style}}
      gl={{preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false}}
    >
      <Driver factory={factory} frameRef={frameRef} assets={assets} />
    </ThreeCanvas>
  );
};
