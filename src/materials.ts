import * as THREE from 'three';

/**
 * Two steps of direct light with a soft edge. What faces away gets none of it, so it is exactly as dark as a cast shadow
 * and the two run together, as in a painted cel.
 */
const gradient = (() => {
  const N = 256, px = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const nl = ((i + 0.5) / N) * 2 - 1;
    const v = 0.5 * THREE.MathUtils.smoothstep(nl, 0.08, 0.17) + 0.5 * THREE.MathUtils.smoothstep(nl, 0.3, 0.4);
    px.set([v * 255, v * 255, v * 255, 255], i * 4);
  }
  const t = new THREE.DataTexture(px, N, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

/**
 * Shadows take a hue instead of only getting darker, as in the game: whites go lavender, warm paint goes plum, greens
 * go teal and blues go indigo. Add it to the fragment shader of any toon material.
 */
export const tintShadows = (fragmentShader: string) =>
  fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      vec3 shadowTint(vec3 paint) {
        vec3 hue = sqrt(paint / max(max(paint.r, max(paint.g, paint.b)), 0.001));
        vec3 t = mix(vec3(0.92, 0.89, 1.0), vec3(1.0, 0.78, 0.91), smoothstep(0.02, 0.40, hue.r - hue.b));
        t = mix(t, vec3(0.73, 0.91, 1.06), smoothstep(0.0, 0.38, hue.g - max(hue.r, hue.b)));
        t = mix(t, vec3(0.93, 0.78, 1.0), smoothstep(0.0, 0.48, hue.b - hue.g));
        // only the hue: how dark a shadow is, is up to the lights
        return t / dot(t, vec3(0.3, 0.55, 0.15));
      }`,
    )
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      float direct = dot(reflectedLight.directDiffuse, vec3(1.0)), around = dot(reflectedLight.indirectDiffuse, vec3(1.0));
      float shade = 1.0 - smoothstep(0.25, 0.6, direct / max(direct + around, 0.0001));
      vec3 cool = mix(vec3(1.0), shadowTint(diffuseColor.rgb), shade * 0.7);
      reflectedLight.directDiffuse *= cool;
      reflectedLight.indirectDiffuse *= cool;`,
    );

const cache = new Map<string, THREE.MeshToonMaterial>();
const paint = new WeakSet<THREE.Material>();
/** one of the shared, plain colours that never change */
export const isPaint = (m: THREE.Material) => paint.has(m);

/** The same colour, visible from both sides. */
export function toonBothSides(color: string) {
  const key = `${color} both`;
  let m = cache.get(key);
  if (!m) {
    m = toon(color, { fresh: true });
    m.side = THREE.DoubleSide;
    cache.set(key, m);
    paint.add(m);
  }
  return m;
}

export function toon(color: string, opts: { map?: THREE.Texture; emissive?: string; emissiveIntensity?: number; fresh?: boolean } = {}) {
  const key = opts.map || opts.emissive || opts.fresh ? '' : color;
  if (key && cache.has(key)) return cache.get(key)!;
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, map: opts.map ?? null });
  if (opts.emissive) {
    m.emissive = new THREE.Color(opts.emissive);
    m.emissiveIntensity = opts.emissiveIntensity ?? 1;
  }
  m.onBeforeCompile = (s) => (s.fragmentShader = tintShadows(s.fragmentShader));
  m.customProgramCacheKey = () => 'pania-toon';
  if (key) {
    cache.set(key, m);
    paint.add(m);
  }
  return m;
}

export function glow(color: string, intensity = 1.6) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
  return m;
}

export function glowMap(map: THREE.Texture, intensity = 1.4) {
  return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(intensity, intensity, intensity) });
}

export function glass(color: string, opacity = 0.18) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
}

export function additive(color: string, opacity = 0.5) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(2),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
