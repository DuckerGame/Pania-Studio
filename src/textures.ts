import * as THREE from 'three';

export type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** The font of the signs and screens in the room. */
export const signFont = (px: number, weight = 800) => `${weight} ${px}px "Pania Sans", sans-serif`;

/** real pixels per drawing unit of the canvases below */
const DETAIL = 8;

/** A canvas of w x h drawing units, painted at `detail` times that size so it stays smooth up close. */
export function paintedCanvas(w: number, h: number, detail = DETAIL) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * detail);
  c.height = Math.round(h * detail);
  const g = c.getContext('2d')!;
  g.scale(c.width / w, c.height / h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { g, tex };
}

export function canvasTexture(w: number, h: number, draw: Draw, repeat?: [number, number], detail = DETAIL) {
  const { g, tex: t } = paintedCanvas(w, h, detail);
  draw(g, w, h);
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

let seed = 1337;
export function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
export function reseed(s: number) {
  seed = s;
}
export const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)));
  return '#' + c.getHexString();
}

type G = CanvasRenderingContext2D;

export function pill(g: G, x: number, y: number, w: number, h: number, r = Math.min(w, h) / 2) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

export function dot(g: G, x: number, y: number, rx: number, ry = rx, turn = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fill();
}

/** A line through the points, with round ends and corners. */
export function stroke(g: G, width: number, ...pts: [number, number][]) {
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

/** Paints a mark on a repeating tile; what sticks out on one side comes back in on the other. */
function wrapped(g: G, size: number, x: number, y: number, r: number, paint: () => void) {
  for (const ox of [-size, 0, size])
    for (const oy of [-size, 0, size]) {
      if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
      g.save();
      g.translate(x + ox, y + oy);
      paint();
      g.restore();
    }
}

export function brick(base: string, mortar: string) {
  return canvasTexture(32, 32, (g) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, 32, 32);
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? 4 : 0;
      const first = shade(base, (rand() - 0.5) * 0.12);
      for (let col = 0; col < 4; col++) {
        const tone = col ? shade(base, (rand() - 0.5) * 0.12) : first;
        // the last brick of a shifted row runs over the seam
        for (const x of col === 3 && off ? [col * 8 + off, -4] : [col * 8 + off]) {
          g.fillStyle = tone;
          pill(g, x + 0.3, row * 4 + 0.3, 7.3, 3.3, 0.5);
          g.fillStyle = shade(base, 0.05);
          g.globalAlpha = 0.5;
          pill(g, x + 0.8, row * 4 + 0.5, 6.3, 0.5);
          g.globalAlpha = 1;
        }
      }
    }
  });
}

export function planks(base: string, line: string, plankW = 6) {
  return canvasTexture(32, 32, (g) => {
    for (let x = 0; x < 32; x += plankW) {
      const w = Math.min(plankW, 32 - x);
      const cut = 4 + rand() * 24;
      // two boards end to end in every row
      for (const [y0, y1] of [[0, cut], [cut, 32]]) {
        const tone = (rand() - 0.5) * 0.07;
        g.fillStyle = shade(base, tone);
        g.fillRect(x, y0, w, y1 - y0);
        g.save();
        g.beginPath();
        g.rect(x, y0, w, y1 - y0);
        g.clip();
        for (let i = 0; i < 3; i++) {
          const gx = x + 1 + rand() * (w - 2), gy = y0 + rand() * (y1 - y0), len = 3 + rand() * 7;
          g.strokeStyle = shade(base, tone - 0.045);
          g.lineCap = 'round';
          g.lineWidth = 0.22 + rand() * 0.2;
          g.beginPath();
          g.moveTo(gx, gy);
          g.bezierCurveTo(gx + 0.5, gy + len / 3, gx - 0.5, gy + (len * 2) / 3, gx + 0.1, gy + len);
          g.stroke();
        }
        g.restore();
      }
      g.fillStyle = line;
      g.globalAlpha = 0.75;
      g.fillRect(x, 0, 0.35, 32);
      g.fillRect(x, cut, w, 0.35);
      g.globalAlpha = 1;
    }
  });
}

/** Soft blotches, like a wash of watercolour. */
export function speckle(base: string, spread = 0.05, density = 0.25) {
  return canvasTexture(32, 32, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 160 * density; i++) {
      const x = rand() * 32, y = rand() * 32, r = 1.5 + rand() * 4.5, flat = 0.5 + rand() * 0.5, turn = rand() * 3;
      g.fillStyle = shade(base, (rand() - 0.5) * spread * 1.4);
      g.globalAlpha = 0.45;
      wrapped(g, 32, x, y, r, () => dot(g, 0, 0, r, r * flat, turn));
    }
    g.globalAlpha = 1;
  });
}

export function carpetTiles(a: string, b: string) {
  return canvasTexture(32, 32, (g) => {
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        const odd = (x + y) % 2;
        const base = odd ? a : b;
        g.fillStyle = base;
        g.fillRect(x * 16, y * 16, 16, 16);
        // the pile runs across in one tile and along in the next
        g.fillStyle = shade(base, -0.02);
        for (let i = 0.5; i < 16; i += 1.6) odd ? g.fillRect(x * 16, y * 16 + i, 16, 0.6) : g.fillRect(x * 16 + i, y * 16, 0.6, 16);
      }
  });
}

export function plaster(base: string) {
  return speckle(base, 0.025, 0.15);
}

export function livingWall() {
  return canvasTexture(32, 32, (g) => {
    g.fillStyle = '#2f5a2a';
    g.fillRect(0, 0, 32, 32);
    const greens = ['#2c6a33', '#376e2f', '#3f7a34', '#4f9a3c', '#62b04a', '#7cc35a'];
    const N = 420;
    for (let i = 0; i < N; i++) {
      // dark leaves at the back, bright ones in front
      const tone = greens[Math.min(5, Math.floor((i / N) * 5 + rand() * 1.6))];
      const x = rand() * 32, y = rand() * 32, len = 1.1 + rand() * 1.2, turn = 0.6 + rand() * 2;
      wrapped(g, 32, x, y, len, () => {
        g.rotate(turn);
        g.fillStyle = tone;
        g.beginPath();
        g.moveTo(-len, 0);
        g.quadraticCurveTo(0, -len * 0.75, len, 0);
        g.quadraticCurveTo(0, len * 0.75, -len, 0);
        g.fill();
        g.fillStyle = 'rgba(20,50,30,0.28)';
        g.fillRect(-len * 0.8, -0.06, len * 1.6, 0.14);
      });
    }
    for (let i = 0; i < 9; i++) {
      const color = pick(['#f2d36b', '#e88aa0', '#f6f0e4']);
      wrapped(g, 32, rand() * 32, rand() * 32, 1.2, () => {
        g.fillStyle = color;
        for (let k = 0; k < 5; k++) dot(g, Math.cos(k * 1.257) * 0.55, Math.sin(k * 1.257) * 0.55, 0.45);
        g.fillStyle = '#e8a53a';
        dot(g, 0, 0, 0.32);
      });
    }
  }, [1, 1], 16);
}

export type View = 'harbour' | 'rainNight' | 'daylightHills' | 'goldenCity' | 'none' | 'overcastLot';

/** The canvas behind the windows; sky.ts paints the time of day and the weather on it. */
export const VIEW_W = 256, VIEW_H = 48;
export const windowView = () => paintedCanvas(VIEW_W, VIEW_H, 6).tex;

/** The big sign a monitor shows while its agent is not coding, on a screen of 32 x 20 units. */
export function screenSign(g: G, state: string) {
  if (state === 'waiting') {
    g.strokeStyle = g.fillStyle = '#ffc94a';
    stroke(g, 3, [16, 4.5], [16, 10.5]);
    dot(g, 16, 15.6, 1.8);
  } else if (state === 'failed') {
    g.strokeStyle = '#ff5a4f';
    stroke(g, 2.6, [11, 5], [21, 15]);
    stroke(g, 2.6, [21, 5], [11, 15]);
  } else if (state === 'completed') {
    g.strokeStyle = '#6ee08a';
    stroke(g, 2.6, [9.5, 10.5], [14, 15], [23, 5.5]);
  }
}

/** Little code screen for a monitor, 32x20 px. */
export function screenTexture(state: string, accent: string, bg: string, seedVal: number) {
  reseed(seedVal);
  return canvasTexture(32, 20, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (state === 'running' || state === 'boss') {
      const cols = [accent, '#f6f1e7', '#8fd3ff', '#ffd27a', '#c39bff'];
      for (let y = 2; y < h - 1; y += 2) {
        let x = 2 + (rand() < 0.4 ? 2 : 0) + (rand() < 0.2 ? 2 : 0);
        while (x < w - 3 && rand() < 0.85) {
          const len = 1 + Math.floor(rand() * 6);
          g.fillStyle = pick(cols);
          pill(g, x, y, Math.min(len, w - 2 - x), 0.9);
          x += len + 1;
        }
      }
      g.fillStyle = '#ffffff';
      g.fillRect(2 + Math.floor(rand() * 20), h - 3, 2, 1);
    } else if (state === 'waiting' || state === 'failed' || state === 'completed') {
      screenSign(g, state);
    } else {
      for (let i = 0; i < 18; i++) {
        g.fillStyle = pick(['#ffffff', accent, '#8fd3ff']);
        dot(g, rand() * w, rand() * h, 0.4);
      }
    }
  });
}

/** Text on a plate. */
export function labelTexture(text: string, opts: { w: number; h: number; bg: string; fg: string; font?: string; size?: number; border?: string }) {
  return canvasTexture(opts.w, opts.h, (g, w, h) => {
    g.fillStyle = opts.bg;
    g.fillRect(0, 0, w, h);
    if (opts.border) {
      g.strokeStyle = opts.border;
      g.lineWidth = 2;
      g.strokeRect(1, 1, w - 2, h - 2);
    }
    g.fillStyle = opts.fg;
    g.font = opts.font ?? signFont(opts.size ?? h * 0.6);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + h * 0.04, w - 2);
  });
}
