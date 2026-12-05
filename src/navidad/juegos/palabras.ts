// Palabras.
//   peque   colorear un dibujo: elegir color y tocar cada zona; estrella al pintarlas todas
//   mediano 4 rondas: un dibujo y sus letras desordenadas; tocarlas en orden (se dicen en voz alta)
//   mayor   sopa de letras 12×12 con 8 palabras en las 8 direcciones; cronómetro
import { barajar, campana, sonidos, hablar, formatoTiempo, esperar, type Partida, type Frase } from '../motor';
import { dibujosColorear, COLORES } from './colorear';

// ---------- Palabras del nivel mediano (cortas, con su dibujo) ----------

const PALABRAS: Record<string, Array<[string, string, string]>> = {
  // [dibujo, palabra, clave de su audio]
  navidad: [['🎄', 'ÁRBOL', 'arbol'], ['🎁', 'REGALO', 'regalo'], ['🕯️', 'VELA', 'vela'], ['🎀', 'LAZO', 'lazo'], ['🦌', 'RENO', 'reno']],
  invierno: [['❄️', 'NIEVE', 'nieve'], ['⛄', 'MUÑECO', 'muneco'], ['🔥', 'FUEGO', 'fuego'], ['☕', 'CAFÉ', 'cafe'], ['🦉', 'BÚHO', 'buho']],
  reyes: [['👑', 'CORONA', 'corona'], ['🍬', 'DULCE', 'dulce'], ['🌙', 'LUNA', 'luna'], ['📜', 'CARTA', 'carta'], ['🎁', 'REGALO', 'regalo']],
};
PALABRAS.fiesta = PALABRAS.navidad;

// Nombre de cada letra (clave del audio en frases.json: letra.<nombre>)
const LETRA: Record<string, string> = {
  A: 'a', Á: 'a', B: 'be', C: 'ce', D: 'de', E: 'e', É: 'e', F: 'efe', G: 'ge', H: 'hache', I: 'i',
  L: 'ele', M: 'eme', N: 'ene', Ñ: 'enye', O: 'o', R: 'erre', T: 'te', U: 'u', Ú: 'u', V: 'uve', Z: 'zeta',
};

// ---------- Sopa de letras ----------

const SOPA = [
  'NAVIDAD', 'REGALO', 'ESTRELLA', 'CAMPANA', 'NIEVE', 'TURRON', 'REYES', 'CAMELLO', 'BUFANDA',
  'VILLANCICO', 'BELEN', 'CORONA', 'GALLETA', 'TRINEO', 'ANGEL', 'ARBOL', 'PASTOR', 'ZAMBOMBA',
  'MAZAPAN', 'CHIMENEA', 'ROSCON', 'UVAS',
];
const LADO = 12;
const N_SOPA = 8;
const ABC = 'ABCDEFGHIJLMNOPRSTUVZÑ';
// Tonos bien distintos para cada palabra encontrada (rojo, azul, verde, amarillo, morado…)
const TONOS = [0, 210, 120, 45, 280, 175, 330, 90];
const DIRECCIONES = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];

interface Colocada {
  palabra: string;
  celdas: number[];
}

function sopa(): { letras: string[]; colocadas: Colocada[] } {
  for (;;) {
    const letras: string[] = new Array(LADO * LADO).fill('');
    const colocadas: Colocada[] = [];
    const usadas = new Set<string>();
    // Mezcla de direcciones: al menos la mitad en diagonal o al revés
    for (const palabra of barajar(SOPA)) {
      if (colocadas.length === N_SOPA) break;
      if (usadas.has(palabra)) continue;
      let puesta = false;
      for (let intento = 0; intento < 200 && !puesta; intento++) {
        const dir = DIRECCIONES[colocadas.length < 4 ? 2 + Math.floor(Math.random() * 6) : Math.floor(Math.random() * 8)];
        const x0 = Math.floor(Math.random() * LADO);
        const y0 = Math.floor(Math.random() * LADO);
        const celdas: number[] = [];
        for (let i = 0; i < palabra.length; i++) {
          const x = x0 + dir[0] * i;
          const y = y0 + dir[1] * i;
          if (x < 0 || y < 0 || x >= LADO || y >= LADO) break;
          const c = y * LADO + x;
          if (letras[c] && letras[c] !== palabra[i]) break;
          celdas.push(c);
        }
        if (celdas.length !== palabra.length) continue;
        celdas.forEach((c, i) => (letras[c] = palabra[i]));
        colocadas.push({ palabra, celdas });
        usadas.add(palabra);
        puesta = true;
      }
    }
    if (colocadas.length < N_SOPA) continue;
    for (let c = 0; c < letras.length; c++) if (!letras[c]) letras[c] = ABC[Math.floor(Math.random() * ABC.length)];
    return { letras, colocadas };
  }
}

export function iniciar(cont: HTMLElement, p: Partida) {
  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  cont.appendChild(marcador);

  let terminado = false;
  let reloj = 0;

  // ---------- Peque: colorear ----------

  function colorear() {
    const lienzo = document.createElement('div');
    lienzo.className = 'colorear';
    lienzo.innerHTML = dibujosColorear[p.tema] ?? dibujosColorear.navidad;
    const paleta = document.createElement('div');
    paleta.className = 'paleta';
    cont.append(lienzo, paleta);

    let color = COLORES[0];
    const botones = COLORES.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'paleta__color';
      b.style.background = c;
      b.setAttribute('aria-label', 'Color');
      b.setAttribute('aria-pressed', String(c === color));
      b.addEventListener('click', () => {
        color = c;
        botones.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sonidos.toque();
      });
      paleta.appendChild(b);
      return b;
    });

    const zonas = [...lienzo.querySelectorAll<SVGElement>('.zona')];
    const pintadas = new Set<SVGElement>();
    const pintar = () => {
      marcador.textContent = '🖍️ ' + '⭐'.repeat(pintadas.size) + '·'.repeat(zonas.length - pintadas.size);
    };
    pintar();

    lienzo.addEventListener('click', (e) => {
      const z = (e.target as Element).closest<SVGElement>('.zona');
      if (!z || terminado) return;
      z.style.fill = color;
      z.animate([{ opacity: 0.4 }, { opacity: 1 }], 250);
      const nueva = !pintadas.has(z);
      pintadas.add(z);
      campana(523 * Math.pow(2, (pintadas.size % 8) / 12));
      pintar();
      if (nueva && pintadas.size === zonas.length) {
        terminado = true;
        setTimeout(() => p.alGanar(), 900);
      }
    });
  }

  // ---------- Mediano: ordenar letras ----------

  async function ordenar() {
    const rondas = 4;
    const lista = barajar(PALABRAS[p.tema] ?? PALABRAS.navidad).slice(0, rondas);
    const dibujo = document.createElement('div');
    dibujo.className = 'letras__dibujo';
    const huecos = document.createElement('div');
    huecos.className = 'letras__huecos';
    const fichas = document.createElement('div');
    fichas.className = 'letras__fichas';
    cont.append(dibujo, huecos, fichas);

    for (let r = 0; r < rondas && !terminado; r++) {
      const [emoji, palabra, audio] = lista[r];
      marcador.textContent = '⭐'.repeat(r) + '·'.repeat(rondas - r);
      dibujo.textContent = emoji;
      dibujo.animate([{ scale: 0.5 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
      const letras = [...palabra];
      huecos.innerHTML = '';
      const casillas = letras.map(() => {
        const h = document.createElement('span');
        h.className = 'letras__hueco';
        huecos.appendChild(h);
        return h;
      });
      fichas.innerHTML = '';
      // Desordenadas (y nunca en el orden bueno)
      let orden = barajar(letras);
      while (orden.join('') === palabra && letras.length > 1) orden = barajar(letras);
      for (const l of orden) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'letras__ficha';
        b.textContent = l;
        fichas.appendChild(b);
      }

      await new Promise<void>((listo) => {
        let n = 0;
        const tocar = (e: Event) => {
          const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.letras__ficha');
          if (!b || b.disabled || terminado) return;
          if (b.textContent === letras[n]) {
            b.disabled = true;
            casillas[n].textContent = letras[n];
            casillas[n].classList.add('letras__hueco--lleno');
            void hablar(`letra.${LETRA[letras[n]]}` as Frase);
            n++;
            if (n === letras.length) {
              fichas.removeEventListener('click', tocar);
              listo();
            }
          } else {
            sonidos.fallo();
            b.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], 300);
          }
        };
        fichas.addEventListener('click', tocar);
      });
      await esperar(600);
      huecos.classList.add('letras__huecos--bien');
      campana(1046.5);
      void hablar(`palabra.${audio}` as Frase);
      await esperar(1600);
      huecos.classList.remove('letras__huecos--bien');
    }
    if (!terminado) {
      marcador.textContent = '⭐'.repeat(rondas);
      terminado = true;
      p.alGanar();
    }
  }

  // ---------- Mayor: sopa de letras ----------

  function sopaDeLetras() {
    const { letras, colocadas } = sopa();
    const lista = document.createElement('div');
    lista.className = 'sopa__lista';
    const tablero = document.createElement('div');
    tablero.className = 'sopa';
    tablero.style.setProperty('--lado', String(LADO));
    cont.append(lista, tablero);

    const fichasLista = new Map<string, HTMLElement>();
    for (const { palabra } of [...colocadas].sort((a, b) => a.palabra.localeCompare(b.palabra))) {
      const s = document.createElement('span');
      s.className = 'sopa__palabra';
      s.textContent = palabra;
      lista.appendChild(s);
      fichasLista.set(palabra, s);
    }
    const celdas = letras.map((l) => {
      const d = document.createElement('div');
      d.className = 'sopa__letra';
      d.textContent = l;
      tablero.appendChild(d);
      return d;
    });

    const pendientes = new Map(colocadas.map((c) => [c.palabra, c]));
    const inicio = Date.now();
    const pintar = () => {
      marcador.textContent = `⏱️ ${formatoTiempo(Date.now() - inicio)} · ${N_SOPA - pendientes.size} de ${N_SOPA}`;
    };
    pintar();
    reloj = window.setInterval(pintar, 500);

    const celdaEn = (x: number, y: number) => {
      const r = tablero.getBoundingClientRect();
      const cx = Math.floor(((x - r.left) / r.width) * LADO);
      const cy = Math.floor(((y - r.top) / r.height) * LADO);
      return cx < 0 || cy < 0 || cx >= LADO || cy >= LADO ? -1 : cy * LADO + cx;
    };
    /** Celdas en línea recta (horizontal, vertical o diagonal) entre dos celdas; [] si no están alineadas */
    const linea = (a: number, b: number) => {
      const dx = (b % LADO) - (a % LADO);
      const dy = Math.floor(b / LADO) - Math.floor(a / LADO);
      if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) return [];
      const n = Math.max(Math.abs(dx), Math.abs(dy));
      return Array.from({ length: n + 1 }, (_, i) => a + (Math.sign(dy) * LADO + Math.sign(dx)) * i);
    };
    const marcar = (lista: number[]) => {
      celdas.forEach((c) => c.classList.remove('sopa__letra--marcada'));
      lista.forEach((i) => celdas[i].classList.add('sopa__letra--marcada'));
    };

    let colorN = 0;
    function comprobar(sel: number[]) {
      marcar([]);
      if (sel.length < 2) return;
      const texto = sel.map((i) => letras[i]).join('');
      const alReves = [...texto].reverse().join('');
      const hallada = [...pendientes.keys()].find((w) => w === texto || w === alReves);
      if (!hallada) {
        sonidos.fallo();
        return;
      }
      pendientes.delete(hallada);
      colorN++;
      sel.forEach((i) => {
        celdas[i].classList.add('sopa__letra--hallada');
        celdas[i].style.setProperty('--tono', String(TONOS[(colorN - 1) % TONOS.length]));
      });
      fichasLista.get(hallada)!.classList.add('sopa__palabra--hallada');
      campana(523 * Math.pow(2, colorN / 12));
      pintar();
      if (!pendientes.size) {
        terminado = true;
        clearInterval(reloj);
        const ms = Date.now() - inicio;
        setTimeout(() => p.alGanar(ms), 900);
      }
    }

    // Deslizar de la primera letra a la última, o tocar la primera y luego la última
    let ancla = -1;
    tablero.addEventListener('pointerdown', (e) => {
      if (terminado) return;
      e.preventDefault();
      const desde = celdaEn(e.clientX, e.clientY);
      if (desde < 0) return;
      if (ancla >= 0 && ancla !== desde) {
        const sel = linea(ancla, desde);
        ancla = -1;
        comprobar(sel);
        return;
      }
      tablero.setPointerCapture(e.pointerId);
      let hasta = desde;
      marcar([desde]);
      const mover = (ev: PointerEvent) => {
        const c = celdaEn(ev.clientX, ev.clientY);
        if (c < 0 || c === hasta) return;
        const l = linea(desde, c);
        if (l.length) {
          hasta = c;
          marcar(l);
        }
      };
      const soltar = () => {
        tablero.removeEventListener('pointermove', mover);
        tablero.removeEventListener('pointerup', soltar);
        tablero.removeEventListener('pointercancel', soltar);
        if (hasta === desde) {
          // Un toque: queda marcada como primera letra
          ancla = desde;
          marcar([desde]);
          return;
        }
        ancla = -1;
        comprobar(linea(desde, hasta));
      };
      tablero.addEventListener('pointermove', mover);
      tablero.addEventListener('pointerup', soltar);
      tablero.addEventListener('pointercancel', soltar);
    });
  }

  p.instrucciones(`palabras.${p.nivel}`);
  if (p.nivel === 'peque') colorear();
  else if (p.nivel === 'mediano') void ordenar();
  else sopaDeLetras();

  return () => {
    terminado = true;
    clearInterval(reloj);
  };
}
