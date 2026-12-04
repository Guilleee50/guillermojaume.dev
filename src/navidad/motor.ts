// Utilidades comunes de la edición navidad (solo en el navegador).
import type { Nivel } from './dias';

const CLAVE_NIVEL = 'navidad:nivel';
const CLAVE_ESTRELLAS = 'navidad:estrellas';
const CLAVE_RECORDS = 'navidad:records';
const CLAVE_SONIDO = 'navidad:sonido';
const CLAVE_VOZ = 'navidad:voz';

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const v = localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

function guardar(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Modo privado o almacenamiento lleno: se juega igual, sin guardar
  }
}

// ---------- Nivel ----------

export function nivelActual(): Nivel | null {
  const n = leer<string | null>(CLAVE_NIVEL, null);
  return n === 'peque' || n === 'mediano' || n === 'mayor' ? n : null;
}

export function elegirNivel(n: Nivel) {
  guardar(CLAVE_NIVEL, n);
}

// ---------- Estrellas y récords ----------

type Estrellas = Record<string, Nivel[]>;

export function estrellas(): Estrellas {
  return leer<Estrellas>(CLAVE_ESTRELLAS, {});
}

export function ganarEstrella(dia: number, nivel: Nivel) {
  const e = estrellas();
  const lista = new Set(e[dia] ?? []);
  lista.add(nivel);
  e[dia] = [...lista];
  guardar(CLAVE_ESTRELLAS, e);
}

/** Guarda el mejor tiempo (ms) del día; devuelve true si es récord nuevo */
export function registrarTiempo(dia: number, ms: number): boolean {
  const r = leer<Record<string, number>>(CLAVE_RECORDS, {});
  if (r[dia] !== undefined && r[dia] <= ms) return false;
  r[dia] = ms;
  guardar(CLAVE_RECORDS, r);
  return true;
}

export function mejorTiempo(dia: number): number | undefined {
  return leer<Record<string, number>>(CLAVE_RECORDS, {})[dia];
}

export function formatoTiempo(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- Fecha (hora de Madrid) ----------

export function hoyMadrid(): string {
  // en-CA da AAAA-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

// ---------- Sonido ----------

let ctx: AudioContext | null = null;

export function sonidoActivo(): boolean {
  return leer<boolean>(CLAVE_SONIDO, true);
}

export function cambiarSonido(activo: boolean) {
  guardar(CLAVE_SONIDO, activo);
  if (!activo && 'speechSynthesis' in window) speechSynthesis.cancel();
}

function audio(): AudioContext | null {
  if (!sonidoActivo()) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function nota(freq: number, inicio: number, dur: number, tipo: OscillatorType = 'sine', vol = 0.18) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + inicio;
  const osc = a.createOscillator();
  const gan = a.createGain();
  osc.type = tipo;
  osc.frequency.value = freq;
  gan.gain.setValueAtTime(0.0001, t);
  gan.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  gan.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gan).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Campanita: nota con armónico, para tocar algo */
export function campana(freq = 880) {
  nota(freq, 0, 0.6, 'sine', 0.15);
  nota(freq * 2.01, 0, 0.35, 'sine', 0.05);
}

export const sonidos = {
  toque: () => nota(660, 0, 0.12, 'triangle', 0.12),
  acierto: () => {
    nota(784, 0, 0.18, 'triangle');
    nota(1047, 0.1, 0.3, 'triangle');
  },
  // Suave a propósito: fallar no es "malo"
  fallo: () => nota(330, 0, 0.2, 'sine', 0.08),
  victoria: () => {
    // Jingle Bells (dominio público): mi mi mi, mi mi mi, mi sol do re mi
    const E = 659, G = 784, C = 523, D = 587;
    const m: Array<[number, number]> = [
      [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
    ];
    let t = 0;
    for (const [f, d] of m) {
      nota(f, t * 0.17, d * 0.17 + 0.15, 'triangle', 0.14);
      t += d;
    }
  },
};

// ---------- Voz ----------

/** La voz se puede quitar aparte de los sonidos (y el botón de sonido quita las dos cosas) */
export function vozActiva(): boolean {
  return leer<boolean>(CLAVE_VOZ, true);
}

export function cambiarVoz(activa: boolean) {
  guardar(CLAVE_VOZ, activa);
  if (!activa && 'speechSynthesis' in window) speechSynthesis.cancel();
}

let voz: SpeechSynthesisVoice | null | undefined;

function vozEspanola(): SpeechSynthesisVoice | null {
  if (voz !== undefined) return voz;
  const voces = speechSynthesis.getVoices();
  if (!voces.length) return null; // aún cargando: se reintenta la próxima vez
  voz = voces.find((v) => v.lang === 'es-ES') ?? voces.find((v) => v.lang.startsWith('es')) ?? null;
  return voz;
}

export function decir(texto: string) {
  if (!sonidoActivo() || !vozActiva() || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'es-ES';
  u.rate = 0.95;
  u.pitch = 1;
  const v = vozEspanola();
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// ---------- Confeti ----------

export function confeti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cosas = ['⭐', '❄️', '🎉', '✨', '🎁', '🎄'];
  const capa = document.createElement('div');
  capa.className = 'confeti';
  capa.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 40; i++) {
    const s = document.createElement('span');
    s.textContent = cosas[i % cosas.length];
    s.style.left = `${Math.random() * 100}%`;
    s.style.animationDelay = `${Math.random() * 0.8}s`;
    s.style.animationDuration = `${2 + Math.random() * 1.5}s`;
    s.style.fontSize = `${1.2 + Math.random() * 1.4}rem`;
    capa.appendChild(s);
  }
  document.body.appendChild(capa);
  setTimeout(() => capa.remove(), 4000);
}

// ---------- Útiles ----------

export function barajar<T>(lista: readonly T[]): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Lo que recibe cada juego */
export interface Partida {
  nivel: Nivel;
  dia: number;
  dibujos: readonly string[];
  /** Llamar al terminar; ms solo en el nivel de mayores (cronómetro) */
  alGanar: (ms?: number) => void;
  /** Texto de instrucciones (se lee en voz alta y con el botón 🔊) */
  instrucciones: (texto: string) => void;
}
