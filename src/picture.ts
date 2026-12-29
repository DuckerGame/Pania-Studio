import * as THREE from 'three';

/** Objects on this layer (glass, lasers, haze) are drawn in color but skipped for outline detection. */
export const FX_LAYER = 1;

/** How the picture is being drawn right now. `unit`: rendered pixels per stroke (one ink line, one rain streak). */
export const frame = { unit: 1.5 };

export interface PostConfig {
  exposure: number;
  saturation: number;
  contrast: number;
  tint: [number, number, number];
  vignette: number;
  bloom: number;
  bloomThreshold: number;
  /** how dark the ink lines around things are, 0..1 */
  outline: number;
  /** how much the edges that face the light are lifted */
  highlight: number;
}

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** what shines, at a quarter of the size */
const brightFragment = /* glsl */ `
uniform sampler2D tMap, tDepth;
uniform vec2 texel;
uniform float threshold;
varying vec2 vUv;
vec3 lit(vec2 uv) {
  vec3 s = min(texture2D(tMap, uv).rgb, vec3(6.0));
  float l = max(max(s.r, s.g), s.b);
  // the backdrop around the room may be bright, but it does not shine
  return s * max(l - threshold, 0.0) / max(l, 0.001) * step(texture2D(tDepth, uv).r, 0.9999);
}
void main() {
  gl_FragColor = vec4(0.25 * (lit(vUv + texel) + lit(vUv - texel) + lit(vUv + vec2(texel.x, -texel.y)) + lit(vUv + vec2(-texel.x, texel.y))), 1.0);
}
`;

const blurFragment = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 dir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.227;
  c += (texture2D(tMap, vUv + dir * 1.385).rgb + texture2D(tMap, vUv - dir * 1.385).rgb) * 0.316;
  c += (texture2D(tMap, vUv + dir * 3.231).rgb + texture2D(tMap, vUv - dir * 3.231).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}
`;

const fragment = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tNormal;
uniform sampler2D tBloom;
uniform vec2 resolution;
uniform float line;
uniform float exposure, saturation, contrast, vignette, bloom, outline, highlight;
uniform vec3 tint;
varying vec2 vUv;

const int PAIRS = 6;

float depthAt(vec2 uv) { return texture2D(tDepth, uv).r; }
vec3 normalAt(vec2 uv) { return texture2D(tNormal, uv).rgb * 2.0 - 1.0; }

/** soft shoulder, open shadows: the paint stays bright and flat, nothing sinks into black */
vec3 develop(vec3 x) { return 1.0 - exp(-1.7 * x); }

void main() {
  vec3 col = texture2D(tColor, vUv).rgb;
  float d = depthAt(vUv);
  vec3 n = normalAt(vUv);

  // Pairs of samples on opposite sides: a slope cancels out, a step does not. How many of the pairs see the step
  // tells how close the edge is, which gives the line its soft rim.
  float ink = 0.0, crease = 0.0;
  for (int i = 0; i < PAIRS; i++) {
    float a = (float(i) + 0.5) * 3.14159 / float(PAIRS);
    vec2 o = vec2(cos(a), sin(a)) * line * (mod(float(i), 2.0) < 0.5 ? 1.0 : 0.6) / resolution;
    float d1 = depthAt(vUv + o), d2 = depthAt(vUv - o);
    ink += smoothstep(0.0012, 0.0032, abs(d1 + d2 - 2.0 * d));
    vec3 n1 = normalAt(vUv + o), n2 = normalAt(vUv - o);
    float same = step(abs(d1 - d), 0.0025) * step(abs(d2 - d), 0.0025);
    crease += same * smoothstep(0.35, 0.8, distance(n1, n2)) * step(dot(n1 + n2 - 2.0 * n, vec3(1.0)), 0.6);
  }
  ink = smoothstep(0.05, 0.75, ink / float(PAIRS));
  crease = smoothstep(0.1, 0.8, crease / float(PAIRS)) * (1.0 - ink);
  col *= 1.0 + highlight * crease;
  // plum ink, darker than what it surrounds but never black
  col = mix(col, col * vec3(0.27, 0.13, 0.21) + vec3(0.012, 0.004, 0.010), ink * outline);

  col += texture2D(tBloom, vUv).rgb * bloom;

  col *= exposure;
  col = develop(col);
  col *= tint;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, saturation);
  col = (col - 0.5) * contrast + 0.5;
  vec2 vc = vUv - 0.5;
  col *= 1.0 - vignette * dot(vc, vc) * 2.2;
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
`;

/** FXAA (after Lottes): smooths what the outline pass draws on top of the anti-aliased colours. */
const smoothFragment = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 texel;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 m = texture2D(tMap, vUv).rgb;
  float nw = luma(texture2D(tMap, vUv + vec2(-1.0, -1.0) * texel).rgb), ne = luma(texture2D(tMap, vUv + vec2(1.0, -1.0) * texel).rgb);
  float sw = luma(texture2D(tMap, vUv + vec2(-1.0, 1.0) * texel).rgb), se = luma(texture2D(tMap, vUv + vec2(1.0, 1.0) * texel).rgb);
  float lm = luma(m), lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float ease = max((nw + ne + sw + se) * 0.03125, 0.0078125);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + ease), -8.0, 8.0) * texel;
  vec3 a = 0.5 * (texture2D(tMap, vUv - dir / 6.0).rgb + texture2D(tMap, vUv + dir / 6.0).rgb);
  vec3 b = 0.5 * a + 0.25 * (texture2D(tMap, vUv - dir * 0.5).rgb + texture2D(tMap, vUv + dir * 0.5).rgb);
  float lb = luma(b);
  gl_FragColor = vec4(hi - lo < 0.04 ? m : lb < lo || lb > hi ? a : b, 1.0);
}
`;

/** The most pixels drawn per frame when the sharpness is on automatic. */
const AUTO_PIXELS = 2.6e6;

/** Draws the scene at the screen's own resolution: smooth edges, soft glow and one thin ink line around everything. */
export class Picture {
  readonly renderer: THREE.WebGLRenderer;
  private colorRT: THREE.WebGLRenderTarget;
  private normalRT: THREE.WebGLRenderTarget;
  private glowRT: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private normalMat = new THREE.MeshNormalMaterial();
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private uniforms: Record<string, THREE.IUniform>;
  private final: THREE.ShaderMaterial;
  private bright: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private smooth: THREE.ShaderMaterial;
  private finalRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  width = 1;
  height = 1;

  /** `sharpness`: rendered pixels per screen pixel, 0 picks one the graphics card can keep up with */
  constructor(canvas: HTMLCanvasElement, public sharpness: number, post: PostConfig) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    this.colorRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    this.normalRT = new THREE.WebGLRenderTarget(1, 1);
    const small = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.glowRT = [small(), small()];

    this.uniforms = {
      tColor: { value: this.colorRT.texture },
      tDepth: { value: this.colorRT.depthTexture },
      tNormal: { value: this.normalRT.texture },
      tBloom: { value: this.glowRT[0].texture },
      resolution: { value: new THREE.Vector2(1, 1) },
      line: { value: 1.5 },
      exposure: { value: post.exposure },
      saturation: { value: post.saturation },
      contrast: { value: post.contrast },
      tint: { value: new THREE.Vector3(...post.tint) },
      vignette: { value: post.vignette },
      bloom: { value: post.bloom },
      outline: { value: post.outline },
      highlight: { value: post.highlight },
    };
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    this.final = pass(fragment, this.uniforms);
    this.bright = pass(brightFragment, { tMap: { value: this.colorRT.texture }, tDepth: { value: this.colorRT.depthTexture }, texel: { value: new THREE.Vector2() }, threshold: { value: post.bloomThreshold } });
    this.blur = pass(blurFragment, { tMap: { value: null }, dir: { value: new THREE.Vector2() } });
    this.smooth = pass(smoothFragment, { tMap: { value: this.finalRT.texture }, texel: this.bright.uniforms.texel });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
    this.quadScene.add(this.quad);
  }

  setPost(p: Partial<PostConfig>) {
    for (const [k, v] of Object.entries(p)) {
      const u = k === 'bloomThreshold' ? this.bright.uniforms.threshold : this.uniforms[k];
      if (!u) continue;
      if (Array.isArray(v)) (u.value as THREE.Vector3).set(v[0], v[1], v[2]);
      else u.value = v;
    }
  }

  setSize(cssWidth: number, cssHeight: number, dpr = 1) {
    const full = cssWidth * cssHeight * dpr * dpr;
    const k = this.sharpness || Math.min(1.5, Math.sqrt(AUTO_PIXELS / full));
    this.width = Math.max(1, Math.round(cssWidth * dpr * k));
    this.height = Math.max(1, Math.round(cssHeight * dpr * k));
    this.renderer.setSize(this.width, this.height, false);
    const el = this.renderer.domElement;
    el.style.width = `${cssWidth}px`;
    el.style.height = `${cssHeight}px`;
    this.colorRT.setSize(this.width, this.height);
    this.normalRT.setSize(this.width, this.height);
    this.finalRT.setSize(this.width, this.height);
    for (const t of this.glowRT) t.setSize(Math.ceil(this.width / 4), Math.ceil(this.height / 4));
    (this.uniforms.resolution.value as THREE.Vector2).set(this.width, this.height);
    (this.bright.uniforms.texel.value as THREE.Vector2).set(1 / this.width, 1 / this.height);
    frame.unit = Math.max(1, 1.5 * dpr * k);
    this.uniforms.line.value = Math.max(0.9, 0.85 * dpr * k);
  }

  private pass(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer;
    camera.layers.enable(FX_LAYER);
    r.setRenderTarget(this.colorRT);
    r.render(scene, camera);

    const bg = scene.background;
    const fog = scene.fog;
    scene.background = NO_NORMAL;
    scene.fog = null;
    scene.overrideMaterial = this.normalMat;
    camera.layers.disable(FX_LAYER);
    // the shadows are the ones of the first pass
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.normalRT);
    r.render(scene, camera);
    r.shadowMap.autoUpdate = true;
    camera.layers.enable(FX_LAYER);
    scene.overrideMaterial = null;
    scene.background = bg;
    scene.fog = fog;

    const [a, b] = this.glowRT;
    this.pass(this.bright, a);
    const { tMap, dir } = this.blur.uniforms;
    // twice, the second time wider
    for (const s of [1, 2]) {
      tMap.value = a.texture;
      dir.value.set(s / a.width, 0);
      this.pass(this.blur, b);
      tMap.value = b.texture;
      dir.value.set(0, s / a.height);
      this.pass(this.blur, a);
    }
    this.pass(this.final, this.finalRT);
    this.pass(this.smooth, null);
  }
}

const NO_NORMAL = new THREE.Color(0.5, 0.5, 1);
