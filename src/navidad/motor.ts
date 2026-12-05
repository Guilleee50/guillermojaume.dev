// Utilidades comunes de la edición navidad (solo en el navegador).
import type { Nivel } from './dias';
import frases from './frases.json';
import indiceVoz from './voz-indice.json';

export type Frase = keyof typeof frases;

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
// Con un jugador elegido ("¿Quién eres?") se guardan aparte para él, como copia de lo que hay en
// el servidor (ranking.ts las descarga con sincronizar), y así se ven igual en cualquier
// dispositivo. Sin jugador, solo en este dispositivo.

type Estrellas = Record<string, Nivel[]>;
type Records = Record<string, number>;

/** Sufijo de las claves: ":<id>" del jugador elegido (lo guarda ranking.ts en navidad:jugador) */
function delJugador(clave: string): string {
  const j = leer<{ id?: unknown } | null>('navidad:jugador', null);
  return j && Number.isInteger(j.id) ? `${clave}:${j.id}` : clave;
}

export function estrellas(): Estrellas {
  return leer<Estrellas>(delJugador(CLAVE_ESTRELLAS), {});
}

export function ganarEstrella(dia: number, nivel: Nivel) {
  const e = estrellas();
  const lista = new Set(e[dia] ?? []);
  lista.add(nivel);
  e[dia] = [...lista];
  guardar(delJugador(CLAVE_ESTRELLAS), e);
}

/** Guarda el mejor tiempo (ms) del día; devuelve true si es récord nuevo */
export function registrarTiempo(dia: number, ms: number): boolean {
  const r = leer<Records>(delJugador(CLAVE_RECORDS), {});
  if (r[dia] !== undefined && r[dia] <= ms) return false;
  r[dia] = ms;
  guardar(delJugador(CLAVE_RECORDS), r);
  return true;
}

export function mejorTiempo(dia: number): number | undefined {
  return leer<Records>(delJugador(CLAVE_RECORDS), {})[dia];
}

/** Sustituye la copia de un jugador por lo que dice el servidor */
export function guardarProgreso(idJugador: number, e: Estrellas, r: Records) {
  guardar(`${CLAVE_ESTRELLAS}:${idJugador}`, e);
  guardar(`${CLAVE_RECORDS}:${idJugador}`, r);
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
  if (!activo) callar();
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
  if (!activa) callar();
}

let voz: SpeechSynthesisVoice | null | undefined;

function vozEspanola(): SpeechSynthesisVoice | null {
  if (voz !== undefined) return voz;
  const voces = speechSynthesis.getVoices();
  if (!voces.length) return null; // aún cargando: se reintenta la próxima vez
  voz = voces.find((v) => v.lang === 'es-ES') ?? voces.find((v) => v.lang.startsWith('es')) ?? null;
  return voz;
}

function decirConElMovil(texto: string) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = 'es-ES';
  u.rate = 0.95;
  const v = vozEspanola();
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

export function textoDe(f: Frase): string {
  return frases[f];
}

// Audios generados con Piper (scripts/generar-voz.sh), en /navidad/voz/. Suenan por Web Audio,
// que ya está desbloqueado por el primer toque (en iPhone, un <audio> tardío no sonaría).
const buffers = new Map<Frase, Promise<AudioBuffer | null>>();
let hablando: AudioBufferSourceNode | null = null;

function cargarVoz(f: Frase): Promise<AudioBuffer | null> {
  let b = buffers.get(f);
  const a = audio();
  if (!a) return Promise.resolve(null); // sin sonido: no se guarda, para cargarla al ponerlo
  if (!b) {
    const v = (indiceVoz as Record<string, string>)[f];
    b =
      v
        ? fetch(`/navidad/voz/${f}.mp3?v=${v}`)
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
            .then((d) => a.decodeAudioData(d))
            .catch(() => null)
        : Promise.resolve(null);
    buffers.set(f, b);
  }
  return b;
}

/** Descarga de antemano las frases de un juego */
export function precargarVoz(...lista: Frase[]) {
  if (sonidoActivo() && vozActiva()) lista.forEach((f) => void cargarVoz(f));
}

export function callar() {
  try {
    hablando?.stop();
  } catch {
    // ya había terminado
  }
  hablando = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

export async function hablar(f: Frase) {
  if (!sonidoActivo() || !vozActiva()) return;
  callar();
  const buffer = await cargarVoz(f);
  const a = audio();
  if (!buffer || !a) return decirConElMovil(frases[f]);
  if (!sonidoActivo() || !vozActiva()) return; // lo han quitado mientras se cargaba
  callar();
  const src = a.createBufferSource();
  src.buffer = buffer;
  src.connect(a.destination);
  src.start();
  hablando = src;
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
  /** Dibujo protagonista del día (p. ej. ❄️ en "Atrapa los copos") */
  objetivo: string;
  /** Tema del día (navidad, invierno, fiesta, reyes) */
  tema: string;
  /** Llamar al terminar; ms solo en el nivel de mayores (cronómetro) */
  alGanar: (ms?: number) => void;
  /** Frase de instrucciones (de frases.json): se muestra escrita y se dice en voz alta */
  instrucciones: (frase: Frase) => void;
}
