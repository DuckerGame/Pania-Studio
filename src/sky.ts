import * as THREE from 'three';
import { sunPosition, sunTimes } from './time';
import { reseed, rand, pick, dot, pill, stroke, VIEW_H, VIEW_W, type View } from './textures';
import type { Picture } from './picture';

const DEG = 180 / Math.PI;

type Key = [number, string];

function keyed(keys: Key[], x: number, out = new THREE.Color()) {
  if (x <= keys[0][0]) return out.set(keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    if (x <= keys[i][0]) {
      const [x0, c0] = keys[i - 1];
      const [x1, c1] = keys[i];
      const t = (x - x0) / (x1 - x0);
      return out.set(c0).lerp(new THREE.Color(c1), t);
    }
  }
  return out.set(keys[keys.length - 1][1]);
}

function keyedN(keys: [number, number][], x: number) {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (x <= keys[i][0]) {
      const [x0, y0] = keys[i - 1];
      const [x1, y1] = keys[i];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return keys[keys.length - 1][1];
}

const hex = (c: THREE.Color) => '#' + c.getHexString();

// all keyed by solar altitude in degrees
const SUN_COLOR: Key[] = [[-2, '#ff6a3a'], [2, '#ff8a4a'], [8, '#ffc08a'], [20, '#ffe6c4'], [45, '#fff6e8']];
const SUN_I: [number, number][] = [[-2, 0], [1, 0.6], [6, 1.6], [15, 2.4], [40, 2.8]];
const HEMI_SKY: Key[] = [[-18, '#1a2448'], [-8, '#2c3668'], [-3, '#8a7aa8'], [2, '#f2b9a0'], [10, '#f6e2d0'], [25, '#f2f6ff']];
const HEMI_GROUND: Key[] = [[-18, '#141828'], [-4, '#3a3048'], [4, '#a88a6e'], [20, '#c9b48e']];
const HEMI_I: [number, number][] = [[-18, 0.8], [-6, 0.8], [0, 0.95], [10, 1.5], [25, 1.75]];
const BG: Key[] = [[-18, '#141b30'], [-8, '#1c2240'], [-3, '#5a4a6a'], [1, '#e2a990'], [8, '#e8d6c0'], [20, '#cfe6e2']];
const SKY_TOP: Key[] = [[-18, '#060a1e'], [-10, '#121a40'], [-4, '#2a3470'], [0, '#5a6ab0'], [6, '#7aa6dc'], [20, '#8fcdf0']];
const SKY_HOR: Key[] = [[-18, '#10183a'], [-10, '#24305a'], [-5, '#a05a6a'], [-1, '#f08a5a'], [4, '#ffc08a'], [12, '#f0e6c8'], [25, '#dcefe9']];
const HILL: Key[] = [[-12, '#1a2a2a'], [-3, '#3a4a46'], [3, '#7a8a5a'], [15, '#8fbf7a']];
const HILL2: Key[] = [[-12, '#142220'], [-3, '#2e3e38'], [3, '#5f8a4a'], [15, '#6aa65a']];
const GREY = new THREE.Color('#aab4c4');
const GREY_BG = new THREE.Color('#9aa6b4');
const GREY_SKY = new THREE.Color('#8e99a8');
const FLASH = new THREE.Color('#eef2ff');
// a snow sky is brighter and flatter than a rain sky; snowy land is white by day and blue-grey by night
const SNOW_SKY = new THREE.Color('#a2acbb');
const SNOW_LAND: Key[] = [[-12, '#4a5674'], [-3, '#7783a0'], [3, '#d5dcea'], [15, '#f2f5fb']];
const SNOW_LAND2: Key[] = [[-12, '#414c68'], [-3, '#6a7692'], [3, '#c3ccdc'], [15, '#e2e8f2']];
const EXPOSURE: [number, number][] = [[-18, 1.18], [-4, 1.12], [4, 1.02], [20, 1.0]];

export interface Lamp {
  mat: THREE.MeshBasicMaterial;
  base: THREE.Color;
  /** brightness factor at full night */
  night: number;
  /** brightness factor during the day */
  day: number;
}

export class DayCycle {
  altitude = 0;
  azimuth = 0;
  lampLevel = 0;
  sunrise?: Date;
  sunset?: Date;
  private lastPaintAlt = 999;
  private lastTimesDay = -1;
  private viewCtx: CanvasRenderingContext2D;
  readonly lamps: Lamp[] = [];
  readonly lampLights: { light: THREE.PointLight; max: number }[] = [];
  /** snow: how hard it snows; snowCover: how much lies on the land outside (both 0..1) */
  weather = { cloud: 0, rain: 0, flash: 0, snow: 0, snowCover: 0 };
  private lastPaintT = 0;
  private lastWeatherKey = '';
  /** extra multiplier on top of the daylight, e.g. dimmed for the rave */
  ambience = 1;

  constructor(
    private scene: THREE.Scene,
    private sun: THREE.DirectionalLight,
    private hemi: THREE.HemisphereLight,
    private viewTex: THREE.CanvasTexture | undefined,
    private view: View,
    private pipe: Picture,
    private lat: number,
    private lon: number,
  ) {
    this.viewCtx = (viewTex?.image as HTMLCanvasElement | undefined)?.getContext('2d') ?? document.createElement('canvas').getContext('2d')!;
  }

  /** Moves the office to another place on earth: sun path, sunrise and sunset follow. */
  setLocation(lat: number, lon: number) {
    this.lat = lat;
    this.lon = lon;
    this.lastTimesDay = -1;
  }

  /** 0 in daylight .. 1 at night */
  get darkness() {
    return 1 - THREE.MathUtils.smoothstep(this.altitude, -6, 6);
  }

  addLamp(mat: THREE.MeshBasicMaterial, night = 2.2, day = 0.9) {
    this.lamps.push({ mat, base: mat.color.clone(), night, day });
  }

  addLampLight(light: THREE.PointLight) {
    this.lampLights.push({ light, max: light.intensity });
  }

  update(date: Date) {
    const p = sunPosition(date, this.lat, this.lon);
    const alt = p.altitude * DEG;
    this.altitude = alt;
    this.azimuth = p.azimuth;
    const dayKey = date.getFullYear() * 400 + date.getMonth() * 32 + date.getDate();
    if (dayKey !== this.lastTimesDay) {
      const t = sunTimes(date, this.lat, this.lon);
      this.sunrise = t.rise;
      this.sunset = t.set;
      this.lastTimesDay = dayKey;
    }

    // south = -z, west = +x
    const sunAlt = Math.max(p.altitude, 3.5 / DEG);
    const sunDir = new THREE.Vector3(Math.sin(p.azimuth) * Math.cos(sunAlt), Math.sin(sunAlt), -Math.cos(p.azimuth) * Math.cos(sunAlt));
    const W = this.weather;
    const sunI = keyedN(SUN_I, alt) * (1 - 0.88 * W.cloud) * this.ambience;
    const moonI = 0.32 * (1 - THREE.MathUtils.smoothstep(alt, -6, -1));
    if (sunI >= moonI) {
      this.sun.position.copy(sunDir.multiplyScalar(40));
      this.sun.color.copy(keyed(SUN_COLOR, alt));
      this.sun.intensity = sunI;
    } else {
      const mAz = p.azimuth + Math.PI;
      const mAlt = 38 / DEG;
      this.sun.position.set(Math.sin(mAz) * Math.cos(mAlt), Math.sin(mAlt), -Math.cos(mAz) * Math.cos(mAlt)).multiplyScalar(40);
      this.sun.color.set('#9fb4ff');
      this.sun.intensity = moonI;
    }
    const day = THREE.MathUtils.smoothstep(alt, -6, 6);
    this.hemi.color.copy(keyed(HEMI_SKY, alt)).lerp(GREY, W.cloud * 0.6 * day).lerp(FLASH, Math.min(1, W.flash));
    this.hemi.groundColor.copy(keyed(HEMI_GROUND, alt));
    this.hemi.intensity = (keyedN(HEMI_I, alt) * (1 - 0.38 * W.cloud) + W.flash * 2.4) * this.ambience;
    (this.scene.background as THREE.Color).copy(keyed(BG, alt)).lerp(GREY_BG.clone().multiplyScalar(0.25 + 0.75 * day), W.cloud * 0.55).lerp(SNOW_SKY.clone().multiplyScalar(0.22 + 0.78 * day), W.snow * 0.5);
    this.pipe.setPost({ exposure: keyedN(EXPOSURE, alt) + W.flash * 0.45 });

    this.lampLevel = Math.max(1 - THREE.MathUtils.smoothstep(alt, -4, 9), W.cloud * 0.6 * day);
    for (const l of this.lamps) {
      const f = THREE.MathUtils.lerp(l.day, l.night, this.lampLevel);
      l.mat.color.copy(l.base).multiplyScalar(f);
    }
    for (const l of this.lampLights) l.light.intensity = l.max * this.lampLevel;

    const now = performance.now();
    // rain itself is 3D (rain.ts); the view only needs repainting for haze, lightning and slow cloud drift
    const wkey = `${W.cloud.toFixed(2)}|${W.rain.toFixed(2)}|${Math.round(W.flash * 25)}|${W.snow.toFixed(2)}|${(Math.round(W.snowCover * 25) / 25).toFixed(2)}`;
    if (this.viewTex && (Math.abs(alt - this.lastPaintAlt) > 0.25 || wkey !== this.lastWeatherKey || now - this.lastPaintT > 4000)) {
      this.paintView(alt, p.azimuth);
      this.lastPaintAlt = alt;
      this.lastWeatherKey = wkey;
      this.lastPaintT = now;
    }
  }

  private paintView(alt: number, az: number) {
    const g = this.viewCtx;
    const w = VIEW_W, h = VIEW_H;
    const W = this.weather;
    const dayK = THREE.MathUtils.smoothstep(alt, -6, 6);
    const overcast = GREY_SKY.clone().lerp(SNOW_SKY, Math.min(1, W.snow * 1.4)).multiplyScalar(0.18 + 0.82 * dayK);
    const cover = W.snowCover;
    const hill = keyed(HILL, alt).lerp(keyed(SNOW_LAND, alt), cover);
    const hill2 = keyed(HILL2, alt).lerp(keyed(SNOW_LAND2, alt), cover);
    const top = keyed(SKY_TOP, alt).lerp(overcast.clone().multiplyScalar(0.8), W.cloud * 0.85).lerp(FLASH, W.flash * 0.8);
    const hor = keyed(SKY_HOR, alt).lerp(overcast, W.cloud * 0.8).lerp(FLASH, W.flash * 0.6);
    const fade = g.createLinearGradient(0, 0, 0, h * 0.75);
    fade.addColorStop(0, hex(top));
    fade.addColorStop(1, hex(hor));
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    reseed(4242);
    const night = (1 - THREE.MathUtils.smoothstep(alt, -10, -3)) * (1 - W.cloud);
    if (night > 0.05) {
      for (let i = 0; i < 90; i++) {
        const x = rand() * w, y = rand() * (h - 18), r = 0.18 + rand() * 0.3;
        if (rand() < night) {
          g.fillStyle = rand() < 0.2 ? '#fff4d0' : '#c8d4ff';
          dot(g, x, y, r);
        }
      }
      // a crescent
      g.fillStyle = '#f4ecd0';
      g.beginPath();
      g.arc(50, 9, 3.4, 0.5, Math.PI * 2 - 0.9);
      g.quadraticCurveTo(48.6, 8.6, 50 + 3.4 * Math.cos(0.5), 9 + 3.4 * Math.sin(0.5));
      g.fill();
    }
    // the windows face south: azimuth 0 sits in the middle of the view, west to the right
    if (alt > -3 && W.cloud < 0.6) {
      const sx = w / 2 + (az / (Math.PI / 2)) * (w / 2.2);
      const sy = h - 16 - alt * 1.1;
      const sc = keyed(SUN_COLOR, alt).lerp(new THREE.Color('#ffffff'), alt > 20 ? 0.6 : 0.2);
      g.fillStyle = hex(sc.clone().lerp(hor, 0.5));
      dot(g, sx, sy, 6.8);
      g.fillStyle = hex(sc);
      dot(g, sx, sy, 4.6);
    }
    if (alt > 2 || W.cloud > 0.1) {
      const cc = new THREE.Color('#ffffff').lerp(GREY_SKY.clone().multiplyScalar(0.55 + 0.45 * dayK), W.cloud);
      const body = hex(cc), under = hex(cc.clone().lerp(top, 0.35));
      const drift = (performance.now() / 4000) % w;
      const n = 3 + Math.round(W.cloud * 7);
      g.globalAlpha = 0.9 * Math.max(dayK, W.cloud);
      for (let i = 0; i < n; i++) {
        const cx = (([30, 120, 200, 70, 160, 240, 10, 100, 180, 220][i] + drift * (0.4 + (i % 3) * 0.2)) % (w + 40)) - 20;
        const cy = [9, 6, 11, 4, 13, 7, 14, 4, 10, 5][i];
        const k = (0.85 + (i % 3) * 0.15) * (1 + W.cloud * 0.9);
        cloud(g, cx, cy + 0.8 * k, k, under);
        cloud(g, cx, cy, k, body);
      }
      g.globalAlpha = 1;
    }
    const light = { alt, dayK, cover, hill, hill2, hor };
    if (this.view === 'harbour') this.paintHarbour(g, light);
    else this.paintHills(g, light);
    if (W.rain > 0.02) this.veil(g, hor.clone().lerp(overcast, 0.5), h - 30, h, W.rain * 0.26);
    // falling snow in the distance: the land fades into the sky
    if (W.snow > 0.02) this.veil(g, hor.clone().lerp(overcast, 0.6), h - 34, h - 13, W.snow * 0.3);
    if (W.flash > 0.35) {
      reseed(Math.floor(performance.now() / 600));
      const bolt: [number, number][] = [[40 + rand() * (w - 80), 0]];
      while (bolt[bolt.length - 1][1] < h - 18) bolt.push([bolt[bolt.length - 1][0] + rand() * 7 - 3.5, bolt[bolt.length - 1][1] + 2 + rand() * 3]);
      g.strokeStyle = 'rgba(190,205,255,0.5)';
      stroke(g, 1.8, ...bolt);
      g.strokeStyle = '#ffffff';
      stroke(g, 0.7, ...bolt);
    }
    this.viewTex!.needsUpdate = true;
  }

  /** a wash over the land that fades out at its upper edge */
  private veil(g: CanvasRenderingContext2D, color: THREE.Color, y0: number, y1: number, strength: number) {
    const rgb = `${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)}`;
    const v = g.createLinearGradient(0, y0, 0, y1);
    v.addColorStop(0, `rgba(${rgb},0)`);
    v.addColorStop(0.5, `rgba(${rgb},${strength.toFixed(3)})`);
    v.addColorStop(1, `rgba(${rgb},${(strength * 0.8).toFixed(3)})`);
    g.fillStyle = v;
    g.fillRect(0, y0, VIEW_W, y1 - y0);
  }

  private paintHills(g: CanvasRenderingContext2D, { alt, cover, hill, hill2 }: Light) {
    const w = VIEW_W, h = VIEW_H;
    land(g, hex(hill), (x) => h - 20 - Math.sin(x / 30) * 5 - Math.sin(x / 11) * 1.4);
    land(g, hex(hill2), (x) => h - 10 - Math.sin(x / 17 + 2) * 3);
    const leaf = hex(keyed(HILL2, alt).multiplyScalar(0.75)), leafLit = hex(keyed(HILL2, alt).multiplyScalar(0.92));
    for (let i = 0; i < 26; i++) {
      const tx = rand() * w, ty = h - 8 - rand() * 6;
      g.fillStyle = leaf;
      g.fillRect(tx - 0.35, ty - 2, 0.7, 2.6);
      dot(g, tx, ty - 3.6, 2.4, 2.8);
      // the lit side, or snow on it
      g.fillStyle = cover > 0.3 ? hex(hill) : leafLit;
      dot(g, tx - 0.5, ty - 4.8, 1.5, 1.2);
    }
    for (let i = 0; i < 14; i++) this.house(g, rand() * w, h - 14 - rand() * 8, alt, cover > 0.3 ? hex(hill) : hex(keyed(HILL2, alt).multiplyScalar(0.45)));
  }

  private house(g: CanvasRenderingContext2D, x: number, y: number, alt: number, roof: string) {
    g.fillStyle = hex(keyed(HILL2, alt).multiplyScalar(0.6));
    g.fillRect(x, y, 5, 3);
    g.fillStyle = roof;
    g.beginPath();
    g.moveTo(x - 0.6, y + 0.2);
    g.lineTo(x + 2.5, y - 1.8);
    g.lineTo(x + 5.6, y + 0.2);
    g.fill();
    if (rand() < this.lampLevel * 0.9) {
      g.fillStyle = pick(['#ffd27a', '#ffe9b0', '#ffc070']);
      g.fillRect(x + 0.9, y + 1, 1.1, 1.1);
      g.fillRect(x + 3, y + 1, 1.1, 1.1);
    }
  }

  /** the sea off Lumeria: headlands, a lighthouse and boats */
  private paintHarbour(g: CanvasRenderingContext2D, { alt, dayK, hill, hill2, hor, cover }: Light) {
    const w = VIEW_W, h = VIEW_H, sea = h - 20;
    /** paint in the light of the hour */
    const lit = (c: string, glow = 0.24) => {
      const k = glow + (1 - glow) * dayK;
      const col = new THREE.Color(c);
      return hex(col.setRGB(col.r * k * (1 - 0.15 * (1 - dayK)), col.g * k * (1 - 0.08 * (1 - dayK)), col.b * k).lerp(hor, 0.08));
    };
    land(g, hex(hill.clone().lerp(hor, 0.45)), (x) => sea - Math.max(0, Math.sin(x / 34 + 2.2) * 9), sea);
    const coast = (x: number) => sea - Math.max(0, Math.sin(x / 26 + 0.6) * 8 + Math.sin(x / 9) * 1.2);
    land(g, hex(hill), coast, sea);
    for (let i = 0; i < 40; i++) {
      const x = rand() * w, top = coast(x);
      if (sea - top < 3) continue;
      const y = top + rand() * (sea - top - 2);
      if (i % 5 === 0) this.house(g, x, y - 1, alt, cover > 0.3 ? hex(hill) : lit('#d9705a'));
      else {
        g.fillStyle = hex(hill2.clone().multiplyScalar(0.9));
        dot(g, x, y, 1.6, 1.3);
      }
    }
    const water = g.createLinearGradient(0, sea, 0, h);
    water.addColorStop(0, hex(new THREE.Color(lit('#7fd3e6')).lerp(hor, 0.25)));
    water.addColorStop(0.35, lit('#4fb3d9'));
    water.addColorStop(1, lit('#2f8abf'));
    g.fillStyle = water;
    g.fillRect(0, sea, w, h - sea);
    g.fillStyle = hex(hor.clone().lerp(new THREE.Color('#ffffff'), 0.35 * dayK));
    g.globalAlpha = 0.35 + 0.35 * dayK;
    for (let i = 0; i < 90; i++) pill(g, (i * 53) % w, sea + 1 + ((i * 7) % 18), 1.6 + (i % 3) * 1.1, 0.4);
    g.globalAlpha = 1;
    const boats: [number, number, string][] = [[36, sea + 6, '#ffffff'], [98, sea + 3, '#f4c95d'], [142, sea + 9, '#ffffff'], [206, sea + 5, '#e8705f'], [240, sea + 10, '#ffffff']];
    for (const [bx, by, c] of boats) {
      g.save();
      g.translate(bx, by);
      g.scale(0.6, 0.6);
      const x = 0, y = 0;
      const sail = (dx: number, tip: number, out: number, color: string) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x + dx, y - tip);
        g.quadraticCurveTo(x + out, y - tip * 0.42, x + out, y - 1);
        g.lineTo(x + dx, y - 1);
        g.fill();
      };
      sail(0.7, 11, 6.4, lit(c, 0.35));
      sail(-0.5, 9.5, -3.6, lit('#dfe8f2', 0.35));
      g.fillStyle = lit('#6b4226');
      g.fillRect(x - 0.25, y - 12, 0.6, 12);
      g.beginPath();
      g.moveTo(x - 4.4, y);
      g.lineTo(x + 7.4, y);
      g.quadraticCurveTo(x + 5.6, y + 3, x + 3.4, y + 3);
      g.lineTo(x - 1.6, y + 3);
      g.quadraticCurveTo(x - 4, y + 2.4, x - 4.4, y);
      g.fill();
      g.restore();
    }
    // the lighthouse stands on its own rock
    g.fillStyle = lit('#8b7f86');
    g.beginPath();
    g.moveTo(166, sea + 2);
    g.quadraticCurveTo(174, sea - 4, 183, sea + 2);
    g.fill();
    const tower = (y0: number, y1: number, c: string) => {
      const half = (y: number) => 1.9 + ((y + 18) / 18) * 0.9;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(174.5 - half(y0), sea + y0);
      g.lineTo(174.5 + half(y0), sea + y0);
      g.lineTo(174.5 + half(y1), sea + y1);
      g.lineTo(174.5 - half(y1), sea + y1);
      g.fill();
    };
    tower(-18, 0, lit('#fff6e6'));
    tower(-13.5, -10, lit('#d9574a'));
    tower(-6.5, -3, lit('#d9574a'));
    if (this.lampLevel > 0.3) {
      g.fillStyle = `rgba(255,226,138,${(0.22 * this.lampLevel).toFixed(3)})`;
      dot(g, 174.5, sea - 19, 7);
    }
    g.fillStyle = '#ffe28a';
    g.fillRect(172.9, sea - 20.4, 3.2, 2.6);
    g.fillStyle = lit('#d9574a');
    g.beginPath();
    g.moveTo(171.8, sea - 20.4);
    g.lineTo(174.5, sea - 23);
    g.lineTo(177.2, sea - 20.4);
    g.fill();
  }
}

interface Light {
  alt: number;
  dayK: number;
  /** snow on the ground, 0..1 */
  cover: number;
  hill: THREE.Color;
  hill2: THREE.Color;
  hor: THREE.Color;
}

/** Everything below the curve. */
function land(g: CanvasRenderingContext2D, color: string, y: (x: number) => number, bottom = VIEW_H) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, bottom);
  for (let x = 0; x <= VIEW_W; x += 0.5) g.lineTo(x, y(x));
  g.lineTo(VIEW_W, bottom);
  g.fill();
}

function cloud(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  g.fillStyle = color;
  // one path, so a see-through cloud has no seams
  g.beginPath();
  for (const [dx, dy, r] of [[0, 0, 2.6], [3.6, -1.7, 3.5], [8, -2.3, 4], [12.2, -0.9, 3.1], [15.6, 0.3, 2.2]]) {
    g.moveTo(x + (dx + r) * s, y + dy * s);
    g.ellipse(x + dx * s, y + dy * s, r * s, r * s * 0.85, 0, 0, Math.PI * 2);
  }
  g.roundRect(x - 3 * s, y, 21 * s, 2.6 * s, 1.3 * s);
  g.fill();
}
