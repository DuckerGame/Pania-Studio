import type { Thread } from '../source';

const ASSETS = `${import.meta.env.BASE_URL}pania-current/`;
const COLORS = { running: '#4a795d', waiting: '#cf9344', idle: '#8d9990', failed: '#c56558', completed: '#5e8eaf' };
interface Resident { thread: Thread; tag: HTMLButtonElement; slot: number; skin: string }

export class Village {
  private context: CanvasRenderingContext2D;
  private pictures = new Map<string, HTMLImageElement>();
  private people = new Map<string, Resident>();
  private slots: number[][] = [];
  private time = 0;
  private selected: string | null = null;
  private width = 1;
  private height = 1;
  private view = 1;
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private canvas: HTMLCanvasElement, private area: HTMLElement, private labels: HTMLElement, private select: (id: string) => void) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unavailable');
    this.context = context;
    new ResizeObserver(() => this.resize()).observe(area);
    this.resize();
  }
  async load() {
    const response = await fetch(`${ASSETS}manifest.json`);
    if (!response.ok) throw new Error('Missing production asset manifest');
    this.slots = (await response.json()).slots;
    if (!Array.isArray(this.slots) || this.slots.length !== 16) throw new Error('Invalid production map slots');
    const names = ['lumeria', ...['male','female'].flatMap(sex => ['apprentice','mage'].flatMap(outfit => ['idle','walk'].map(motion => `${sex}-${outfit}-${motion}`)))];
    await Promise.all(names.map(async name => {
      const picture = new Image(); picture.src = `${ASSETS}${name}.png`;
      await picture.decode(); this.pictures.set(name, picture);
    }));
    this.canvas.dataset.assets = 'ready';
    this.canvas.dataset.characterSources = 'production-godot-guild-2026-12-28';
    this.canvas.dataset.map = 'panialand-02-terrace-town';
  }
  sync(threads: Thread[]) {
    const visible = threads.slice(0, this.slots.length);
    const ids = new Set(visible.map(t => t.id));
    for (const [id,p] of this.people) if (!ids.has(id)) { p.tag.remove(); this.people.delete(id); }
    visible.forEach((thread,slot) => {
      let person = this.people.get(thread.id);
      if (!person) {
        const tag = document.createElement('button'); tag.type = 'button'; tag.className = 'resident-tag';
        tag.addEventListener('click', () => this.select(thread.id)); this.labels.append(tag);
        const seed = [...thread.id].reduce((n,c) => n + c.charCodeAt(0),0);
        person = {thread,tag,slot,skin:`${seed % 2 ? 'female' : 'male'}-${seed % 4 < 2 ? 'apprentice' : 'mage'}`};
        this.people.set(thread.id,person);
      }
      person.thread = thread; person.slot = slot;
      person.tag.textContent = thread.name; person.tag.dataset.initial = thread.name.slice(0,1);
      person.tag.title = `${thread.name} · ${thread.title}`; person.tag.dataset.status = thread.status;
    });
    this.canvas.dataset.residents = String(visible.length);
  }
  focus(id: string | null) { this.selected = id; }
  zoom(delta: number) { this.view = Math.max(.7,Math.min(1.8,this.view+delta)); }
  reset() { this.view = 1; }
  private resize() {
    this.width = Math.max(1,this.area.clientWidth); this.height = Math.max(1,this.area.clientHeight);
    const dpr = Math.min(devicePixelRatio,2);
    this.canvas.width = Math.round(this.width*dpr); this.canvas.height = Math.round(this.height*dpr);
  }
  update(dt: number, paused: boolean) {
    if (!paused && !this.reducedMotion) this.time += dt;
    const ctx = this.context;
    ctx.setTransform(this.canvas.width/this.width,0,0,this.canvas.height/this.height,0,0);
    ctx.clearRect(0,0,this.width,this.height);
    const background = this.pictures.get('lumeria'); if (!background) return;
    const scale = Math.max(this.width/2400,this.height/1600)*this.view;
    const ox = this.width/2-1200*scale, oy = this.height/2-780*scale;
    ctx.fillStyle = '#e6eadc'; ctx.fillRect(0,0,this.width,this.height);
    ctx.drawImage(background,ox,oy,2400*scale,1600*scale);
    for (const [id,p] of [...this.people].sort((a,b)=>this.slots[a[1].slot][1]-this.slots[b[1].slot][1])) {
      const moving = p.thread.status === 'running' && !this.reducedMotion;
      const frame = Math.floor(this.time*8+p.slot) % 8;
      const [anchorX,anchorY] = this.slots[p.slot];
      const x = ox+(anchorX+(moving ? Math.sin(this.time*.8+p.slot)*10 : 0))*scale;
      const y = oy+anchorY*scale;
      // Captures are from the production model with original paint and shaders.
      const sheet = this.pictures.get(`${p.skin}-${moving ? 'walk':'idle'}`)!;
      const h = 132*scale, w = h*.8;
      ctx.beginPath(); ctx.ellipse(x,y,25*scale,8*scale,0,0,Math.PI*2);
      ctx.fillStyle = '#26382833'; ctx.fill();
      ctx.strokeStyle = COLORS[p.thread.status]; ctx.lineWidth = (id===this.selected?3:1.5); ctx.stroke();
      ctx.drawImage(sheet,frame*256,0,256,320,x-w/2,y-h*.88,w,h);
      p.tag.style.left = `${x}px`; p.tag.style.top = `${y-h*.91}px`;
      p.tag.hidden = x<15 || x>this.width-15 || y-h*.91<15 || y>this.height-30;
      p.tag.classList.toggle('selected',id===this.selected);
    }
  }
}
