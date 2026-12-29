import { LofiEngine, TRACKS, type Track } from './music';
import type { Sfx } from './audio';


export interface Item {
  id: string;
  kind: 'lofi' | 'youtube';
  title: string;
  artist: string;
  mood: string;
  bpm: number;
  /** how much the office parties: 0 calm, 1 rave */
  energy: number;
  videoId?: string;
  start?: number;
  track?: Track;
}

export const RADIO: Item[] = TRACKS.map((t) => ({ id: t.id, kind: 'lofi', title: t.title, artist: t.artist, mood: t.mood, bpm: t.bpm, energy: 0.3, track: t }));

/** The generative radio, plus likes. Playing, volume and skipping: settings menu and the keys m, n, l. */
export class Player {
  current: Item;
  playing = false;
  likes: Set<string>;
  private engine?: LofiEngine;
  private listeners: (() => void)[] = [];
  /** where the last visit stopped: the first play of that track picks up there */
  private resume: { id: string; t: number } | null = null;
  private savedAt = 0;

  constructor(private sfx: Sfx) {
    this.likes = new Set(JSON.parse(localStorage.getItem('pania-studio.likes') ?? '[]') as string[]);
    const last = localStorage.getItem('pania-studio.track');
    this.current = RADIO.find((i) => i.id === last) ?? RADIO[Math.floor(Math.random() * RADIO.length)];
    sfx.onUnlock(() => {
      this.engine = new LofiEngine(sfx.ctx!, sfx.musicBus!, sfx.noise!);
      this.engine.onEnd = () => this.next();
      if (localStorage.getItem('pania-studio.playing') === '1') this.play(this.current);
    });
    try {
      this.resume = JSON.parse(localStorage.getItem('pania-studio.pos') ?? 'null') as { id: string; t: number } | null;
    } catch {
      this.resume = null;
    }
    window.addEventListener('pagehide', () => this.savePos());
  }

  onChange(fn: () => void) {
    this.listeners.push(fn);
  }
  private changed() {
    localStorage.setItem('pania-studio.track', this.current.id);
    localStorage.setItem('pania-studio.playing', this.playing ? '1' : '0');
    for (const f of this.listeners) f();
  }

  private savePos() {
    // before the first play of this visit the stored position is still the one to come back to
    if (this.resume || (!this.playing && !this.position())) return;
    localStorage.setItem('pania-studio.pos', JSON.stringify({ id: this.current.id, t: Math.round(this.position()) }));
  }

  get energy() {
    return this.playing ? this.current.energy : 0;
  }

  /** 0..1 position inside the current beat */
  beatPhase() {
    if (!this.playing) return 0;
    return this.engine?.beatPhase() ?? 0;
  }

  /** seconds into the current track */
  position() {
    return this.progress() * (this.engine?.duration ?? 0);
  }

  beatsPerSecond() {
    return this.playing ? this.current.bpm / 60 : 0;
  }

  progress() {
    return this.engine?.progress() ?? 0;
  }

  play(item: Item) {
    if (!item.track) return;
    this.sfx.unlock();
    this.engine?.stop();
    const at = this.resume?.id === item.id ? this.resume.t : 0;
    this.resume = null;
    this.current = item;
    this.playing = true;
    this.engine?.play(item.track);
    if (at > 1 && this.engine?.duration) this.engine.seek(at / this.engine.duration);
    this.changed();
  }

  toggle() {
    if (!this.playing) return this.play(this.current);
    this.engine?.stop();
    this.playing = false;
    this.changed();
  }

  next(dir = 1) {
    const i = RADIO.findIndex((x) => x.id === this.current.id);
    this.play(RADIO[(i + dir + RADIO.length) % RADIO.length]);
  }

  like(id = this.current.id) {
    if (this.likes.has(id)) this.likes.delete(id);
    else this.likes.add(id);
    localStorage.setItem('pania-studio.likes', JSON.stringify([...this.likes]));
    this.changed();
  }

  update() {
    this.engine?.update();
    if (this.playing && performance.now() - this.savedAt > 2000) {
      this.savedAt = performance.now();
      this.savePos();
    }
  }
}
