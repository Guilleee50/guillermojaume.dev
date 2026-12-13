// Laberinto: llevar el dibujo del día hasta la casa 🏠 arrastrando el dedo por los pasillos
// (también tocando una casilla en línea recta, o con las flechas del teclado).
//   peque   3×4, con el camino marcado con estrellitas
//   mediano 6×8
//   mayor   10×14 y 3 estrellas escondidas que hay que recoger antes de llegar; cronómetro.
//           Se generan laberintos hasta que el recorrido mínimo (salida → 3 estrellas → casa) mide
//           de RECORRIDO_MIN a RECORRIDO_MAX casillas: al azar iba de 120 a 180 y el tiempo
//           dependía del laberinto que tocara (mediana de 4 intentos, menos de 1 ms cada uno)
import { barajar, campana, sonidos, formatoTiempo, type Partida } from '../motor';

const TAMANO = { peque: [3, 4], mediano: [6, 8], mayor: [10, 14] } as const;
const ESTRELLAS = 3;
const RECORRIDO_MIN = 145;
const RECORRIDO_MAX = 155;
const INTENTOS = 500;

// Paredes de cada casilla
const N = 1, E = 2, S = 4, O = 8;
const MOV: Array<[number, number, number, number]> = [
  // dx, dy, pared aquí, pared en la vecina
  [0, -1, N, S],
  [1, 0, E, O],
  [0, 1, S, N],
  [-1, 0, O, E],
];

/** Laberinto perfecto (un solo camino entre dos casillas) con búsqueda en profundidad */
function generar(columnas: number, filas: number): number[] {
  const paredes = new Array(columnas * filas).fill(N | E | S | O);
  const visto = new Array(columnas * filas).fill(false);
  const pila = [0];
  visto[0] = true;
  while (pila.length) {
    const c = pila[pila.length - 1];
    const x = c % columnas;
    const y = Math.floor(c / columnas);
    const opciones = barajar(MOV).filter(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < columnas && ny < filas && !visto[ny * columnas + nx];
    });
    if (!opciones.length) {
      pila.pop();
      continue;
    }
    const [dx, dy, aqui, alli] = opciones[0];
    const v = (y + dy) * columnas + x + dx;
    paredes[c] &= ~aqui;
    paredes[v] &= ~alli;
    visto[v] = true;
    pila.push(v);
  }
  return paredes;
}

/** Distancias desde una casilla y de dónde se llega a cada una (para el camino y las estrellas) */
function recorrer(paredes: number[], columnas: number, desde: number) {
  const dist = new Array(paredes.length).fill(-1);
  const previa = new Array(paredes.length).fill(-1);
  dist[desde] = 0;
  const cola = [desde];
  while (cola.length) {
    const c = cola.shift()!;
    for (const [dx, dy, aqui] of MOV) {
      if (paredes[c] & aqui) continue;
      const v = c + dy * columnas + dx;
      if (dist[v] >= 0) continue;
      dist[v] = dist[c] + 1;
      previa[v] = c;
      cola.push(v);
    }
  }
  return { dist, previa };
}

/** Estrellas de los mayores: en callejones sin salida lejos de la salida y de la casa */
function ponerEstrellas(paredes: number[], dist: number[], columnas: number): Set<number> {
  const total = paredes.length;
  const meta = total - 1;
  const estrellas = new Set<number>();
  const callejones = [...Array(total).keys()]
    .filter((c) => c !== 0 && c !== meta && [N, E, S, O].filter((w) => !(paredes[c] & w)).length === 1)
    .sort((a, b) => dist[b] - dist[a]);
  // Repartidas: de los más lejanos, saltando los que están cerca de una ya elegida
  for (const c of callejones) {
    if (estrellas.size === ESTRELLAS) break;
    const lejos = [...estrellas].every((e) => {
      const ex = e % columnas, ey = Math.floor(e / columnas);
      return Math.abs(ex - (c % columnas)) + Math.abs(ey - Math.floor(c / columnas)) > 4;
    });
    if (lejos) estrellas.add(c);
  }
  return estrellas;
}

/** Casillas del camino más corto que sale de 0, pasa por todas las estrellas y acaba en la casa
 *  (en un laberinto perfecto: dos veces las ramas que hay que recorrer, menos el camino a la casa) */
function recorridoMinimo(estrellas: Set<number>, dist: number[], previa: number[]): number {
  const meta = dist.length - 1;
  const ramas = new Set<number>();
  for (const c of [...estrellas, meta]) for (let x = c; x > 0; x = previa[x]) ramas.add(x);
  return 2 * ramas.size - dist[meta];
}

function crear(nivel: Partida['nivel']) {
  const [columnas, filas] = TAMANO[nivel];
  let mejor: { paredes: number[]; dist: number[]; previa: number[]; estrellas: Set<number>; recorrido: number } | null = null;
  for (let i = 0; i < INTENTOS; i++) {
    const paredes = generar(columnas, filas);
    const { dist, previa } = recorrer(paredes, columnas, 0);
    if (nivel !== 'mayor') return { paredes, dist, previa, estrellas: new Set<number>() };
    const estrellas = ponerEstrellas(paredes, dist, columnas);
    if (estrellas.size < ESTRELLAS) continue;
    const recorrido = recorridoMinimo(estrellas, dist, previa);
    if (recorrido >= RECORRIDO_MIN && recorrido <= RECORRIDO_MAX) return { paredes, dist, previa, estrellas };
    // Por si acaso no saliera ninguno (no pasa): el más cercano
    const lejos = (r: number) => Math.abs(r - (RECORRIDO_MIN + RECORRIDO_MAX) / 2);
    if (!mejor || lejos(recorrido) < lejos(mejor.recorrido)) mejor = { paredes, dist, previa, estrellas, recorrido };
  }
  return mejor!;
}

export function iniciar(cont: HTMLElement, p: Partida) {
  const [columnas, filas] = TAMANO[p.nivel];
  const total = columnas * filas;
  const meta = total - 1;
  const { paredes, previa, estrellas } = crear(p.nivel);

  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const tablero = document.createElement('div');
  tablero.className = `laberinto laberinto--${p.nivel}`;
  tablero.style.setProperty('--columnas', String(columnas));
  tablero.style.setProperty('--filas', String(filas));
  tablero.setAttribute('aria-label', 'Laberinto. Usa las flechas o arrastra el dedo.');
  tablero.tabIndex = 0;
  cont.append(marcador, tablero);

  const casillas = paredes.map((w, c) => {
    const d = document.createElement('div');
    d.className = 'laberinto__casilla';
    if (w & N) d.classList.add('pn');
    if (w & E) d.classList.add('pe');
    if (w & S) d.classList.add('ps');
    if (w & O) d.classList.add('po');
    if (c === meta) d.textContent = '🏠';
    if (estrellas.has(c)) {
      d.textContent = '⭐';
      d.classList.add('laberinto__estrella');
    }
    tablero.appendChild(d);
    return d;
  });

  // Pista de los peques: el camino marcado
  if (p.nivel === 'peque') {
    for (let c = previa[meta]; c > 0; c = previa[c]) casillas[c].classList.add('laberinto__pista');
  }

  const jugador = document.createElement('div');
  jugador.className = 'laberinto__jugador';
  jugador.textContent = p.objetivo;
  tablero.appendChild(jugador);

  let pos = 0;
  let recogidas = 0;
  let inicio = 0;
  let reloj = 0;
  let terminado = false;

  const pintar = () => {
    if (p.nivel === 'mayor') {
      const t = Date.now() - inicio;
      marcador.textContent = `⏱️ ${formatoTiempo(t)} · ⭐ ${recogidas} de ${ESTRELLAS}`;
    } else {
      marcador.textContent = `${p.objetivo} → 🏠`;
    }
  };

  const colocar = () => {
    jugador.style.left = `${((pos % columnas) + 0.5) * (100 / columnas)}%`;
    jugador.style.top = `${(Math.floor(pos / columnas) + 0.5) * (100 / filas)}%`;
    casillas[pos].classList.add('laberinto__pisada');
  };

  /** Un paso en una dirección; false si hay pared */
  function paso(dx: number, dy: number): boolean {
    const mov = MOV.find(([x, y]) => x === dx && y === dy)!;
    if (paredes[pos] & mov[2]) return false;
    pos += dy * columnas + dx;
    colocar();
    if (estrellas.has(pos)) {
      estrellas.delete(pos);
      recogidas++;
      casillas[pos].textContent = '';
      casillas[pos].classList.remove('laberinto__estrella');
      campana(1046.5);
      pintar();
    }
    if (pos === meta) llegar();
    return true;
  }

  function llegar() {
    if (estrellas.size) {
      // Mayores sin todas las estrellas: la casa aún no abre
      sonidos.fallo();
      casillas[meta].animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], 300);
      marcador.animate([{ color: '#ff8080' }, { color: 'inherit' }], 900);
      return;
    }
    terminado = true;
    clearInterval(reloj);
    sonidos.acierto();
    tablero.classList.add('laberinto--hecho');
    const ms = Date.now() - inicio; // al llegar, sin la animación
    setTimeout(() => p.alGanar(p.nivel === 'mayor' ? ms : undefined), 700);
  }

  /** Va hacia una casilla: vecina, o en línea recta sin paredes por medio */
  function irA(destino: number) {
    if (terminado || destino === pos || destino < 0 || destino >= total) return;
    const dx = (destino % columnas) - (pos % columnas);
    const dy = Math.floor(destino / columnas) - Math.floor(pos / columnas);
    if (dx !== 0 && dy !== 0) return;
    const sx = Math.sign(dx);
    const sy = Math.sign(dy);
    let pasos = Math.abs(dx + dy);
    while (pasos-- > 0 && !terminado) {
      if (!paso(sx, sy)) {
        // Choca con una pared: un toque suave, sin castigo
        jugador.animate([{ translate: '-50% -50%' }, { translate: `calc(-50% + ${sx * 6}px) calc(-50% + ${sy * 6}px)` }, { translate: '-50% -50%' }], 200);
        break;
      }
    }
  }

  const casillaEn = (x: number, y: number) => {
    const r = tablero.getBoundingClientRect();
    const cx = Math.floor(((x - r.left) / r.width) * columnas);
    const cy = Math.floor(((y - r.top) / r.height) * filas);
    if (cx < 0 || cy < 0 || cx >= columnas || cy >= filas) return -1;
    return cy * columnas + cx;
  };

  // Arrastrar el dedo: se sigue casilla a casilla
  tablero.addEventListener('pointerdown', (e) => {
    if (terminado) return;
    e.preventDefault();
    tablero.setPointerCapture(e.pointerId);
    irA(casillaEn(e.clientX, e.clientY));
    const mover = (ev: PointerEvent) => irA(casillaEn(ev.clientX, ev.clientY));
    const soltar = () => {
      tablero.removeEventListener('pointermove', mover);
      tablero.removeEventListener('pointerup', soltar);
      tablero.removeEventListener('pointercancel', soltar);
    };
    tablero.addEventListener('pointermove', mover);
    tablero.addEventListener('pointerup', soltar);
    tablero.addEventListener('pointercancel', soltar);
  });

  const teclas: Record<string, [number, number]> = {
    ArrowUp: [0, -1],
    ArrowRight: [1, 0],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
  };
  const alTeclear = (e: KeyboardEvent) => {
    const t = teclas[e.key];
    if (!t || terminado) return;
    e.preventDefault();
    if (!paso(t[0], t[1])) sonidos.fallo();
  };
  document.addEventListener('keydown', alTeclear);

  // Que quepa entero en la pantalla
  const ajustar = () => {
    tablero.style.width = '';
    const arriba = tablero.getBoundingClientRect().top + window.scrollY;
    const alto = Math.max(280, window.innerHeight - arriba - 14);
    tablero.style.width = `min(100%, ${Math.round((alto * columnas) / filas)}px)`;
  };

  p.instrucciones(`laberinto.${p.nivel}`);
  // El laberinto se ve desde el principio: el tiempo cuenta desde ya
  inicio = Date.now();
  if (p.nivel === 'mayor') reloj = window.setInterval(pintar, 500);
  pintar();
  ajustar();
  colocar();
  window.addEventListener('resize', ajustar);

  return () => {
    terminado = true;
    clearInterval(reloj);
    document.removeEventListener('keydown', alTeclear);
    window.removeEventListener('resize', ajustar);
  };
}
