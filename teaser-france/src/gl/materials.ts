import * as THREE from 'three';
import {NOISE} from './glsl';

/**
 * MeshStandard/Physical materials whose colour / roughness come from GLSL
 * functions of the world position (no texture files needed).
 *   colorFn:  vec3 proc_color(vec3 p)
 *   roughFn:  float proc_rough(vec3 p)
 *   bumpFn:   float proc_bump(vec3 p)   (optional, small detail normal)
 */
export const proceduralMaterial = (
  base: THREE.MeshPhysicalMaterialParameters,
  glsl: {color?: string; rough?: string; bump?: string; bumpScale?: number},
) => {
  const m = new THREE.MeshPhysicalMaterial(base);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vProcW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvProcW = (modelMatrix*vec4(transformed,1.0)).xyz;');
    let frag = sh.fragmentShader.replace(
      '#include <common>',
      `#include <common>\nvarying vec3 vProcW;\n${NOISE}\n${glsl.color ?? ''}\n${glsl.rough ?? ''}\n${glsl.bump ?? ''}`,
    );
    if (glsl.color) frag = frag.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= proc_color(vProcW);');
    if (glsl.rough)
      frag = frag.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= proc_rough(vProcW);');
    if (glsl.bump) {
      const s = (glsl.bumpScale ?? 0.02).toFixed(5);
      frag = frag.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float e = 0.02; float b0 = proc_bump(vProcW);
          vec3 g = vec3(proc_bump(vProcW+vec3(e,0,0))-b0, proc_bump(vProcW+vec3(0,e,0))-b0, proc_bump(vProcW+vec3(0,0,e))-b0)/e;
          vec3 gv = (viewMatrix*vec4(g,0.0)).xyz;
          normal = normalize(normal - (gv - dot(gv, normal)*normal)*${s});
        }`,
      );
    }
    sh.fragmentShader = frag;
  };
  return m;
};

/** Warm boxwood / walnut bench-pin wood (grain runs along z). */
export const woodMaterial = (env: THREE.Texture | null) =>
  proceduralMaterial(
    {color: 0xffffff, roughness: 0.62, metalness: 0, envMap: env, envMapIntensity: 0.12, clearcoat: 0.15, clearcoatRoughness: 0.5},
    {
      color: /* glsl */ `vec3 proc_color(vec3 p){
        vec2 q = p.xy*vec2(1.0, 1.0) + vec2(fbm3(p*vec3(0.3,0.3,0.05), 3)*3.0, 0.0);
        float r = length(q*vec2(1.0, 1.4) + vec2(4.0, -86.0));
        float ring = 0.5 + 0.5*sin(r*5.5 + fbm3(p*vec3(0.6,0.6,0.08), 3)*4.0);
        float fine = vnoise3(p*vec3(9.0, 9.0, 0.35));
        vec3 a = vec3(0.13, 0.068, 0.032), b = vec3(0.24, 0.135, 0.065);
        return mix(a, b, ring*0.7 + fine*0.3) * (0.85 + 0.3*fbm3(p*0.7, 2));
      }`,
      rough: /* glsl */ `float proc_rough(vec3 p){ return 0.8 + 0.4*vnoise3(p*vec3(5.0,5.0,0.3)); }`,
      bump: /* glsl */ `float proc_bump(vec3 p){ return vnoise3(p*vec3(14.0,14.0,0.6))*0.5 + vnoise3(p*vec3(40.0,40.0,2.0))*0.2; }`,
      bumpScale: 0.006,
    },
  );

/** Dark honed stone floor (black slate / basalt with faint speckle). */
export const stoneMaterial = (env: THREE.Texture | null) =>
  proceduralMaterial(
    {color: 0xffffff, roughness: 0.62, metalness: 0, envMap: env, envMapIntensity: 0.22},
    {
      color: /* glsl */ `vec3 proc_color(vec3 p){
        float n = fbm3(p*0.12, 5);
        float s = step(0.86, hash13(floor(p*9.0)))*0.5;
        float vein = pow(1.0 - abs(fbm3(p*0.035 + 3.0, 3)*2.0 - 1.0), 30.0);
        return vec3(0.026, 0.024, 0.022)*(0.75 + 0.5*n) + vec3(0.02,0.018,0.016)*s + vec3(0.012,0.011,0.01)*vein;
      }`,
      rough: /* glsl */ `float proc_rough(vec3 p){ return 0.55 + 0.9*fbm3(p*0.2 + 7.0, 4); }`,
      bump: /* glsl */ `float proc_bump(vec3 p){ return fbm3(p*1.6, 4)*0.6 + vnoise3(p*11.0)*0.15; }`,
      bumpScale: 0.004,
    },
  );

/** Black velvet: deep black with soft sheen at grazing angles and fine pile. */
export const velvetMaterial = (env: THREE.Texture | null) =>
  proceduralMaterial(
    {
      color: 0x050505,
      roughness: 1,
      metalness: 0,
      specularIntensity: 0.08,
      sheen: 1,
      sheenColor: new THREE.Color(0.024, 0.02, 0.017),
      sheenRoughness: 0.5,
      envMap: env,
      envMapIntensity: 0.08,
    },
    {
      color: /* glsl */ `vec3 proc_color(vec3 p){ return vec3(0.7 + 0.6*vnoise3(p*60.0)); }`,
      bump: /* glsl */ `float proc_bump(vec3 p){ return vnoise3(p*90.0)*0.5 + fbm3(p*3.0, 3)*0.5; }`,
      bumpScale: 0.003,
    },
  );
