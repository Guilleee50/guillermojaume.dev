// Encuentra: buscar un dibujo entre otros.
//   peque   4 rondas: elegir entre 3 dibujos grandes el que es igual al de arriba
//   mediano 5 rondas: encontrarlo en una escena con 16 dibujos
//   mayor   encontrar 6 dibujos de una lista en una escena con 66 (con otros que se les parecen),
//           en cualquier orden; cronómetro y cada fallo suma 3 segundos
import { barajar, campana, esperar, sonidos, formatoTiempo, type Partida } from '../motor';
import { temas } from '../dias';

// Todos los dibujos de todos los temas, para rellenar las escenas
const TODOS = [...new Set(Object.values(temas).flat())];

// Dibujos parecidos, para despistar a los mayores (solo emojis que se ven en móviles de hace años)
const PARECIDOS: Record<string, string[]> = {
  '🎄': ['🌲', '🌳'], '⭐': ['🌟', '✨'], '🔔': ['🛎️', '🎐'], '❄️': ['💠', '✳️'], '🎁': ['📦', '🛍️'],
  '🦌': ['🐐', '🐎'], '⛄': ['☃️', '👻'], '🍪': ['🥠', '🍘'], '🧦': ['🧤', '👢'], '🕯️': ['🪔', '🧯'],
  '🎀': ['🎗️', '👒'], '🎅': ['🤶', '🧔'], '🧣': ['🧶', '👔'], '🧤': ['🧦', '🥊'], '☕': ['🍵', '🫖'],
  '🏔️': ['⛰️', '🗻'], '🛷': ['🛹', '🎿'], '🐧': ['🐦', '🦆'], '🦉': ['🦅', '🐦'], '🌨️': ['🌧️', '☁️'],
  '⛸️': ['🥾', '👟'], '🔥': ['🧨', '💥'], '🍇': ['🫐', '🍒'], '🎉': ['🎊', '🎏'], '🥂': ['🍾', '🍷'],
  '🕛': ['🕐', '⏰'], '🎊': ['🎉', '🎏'], '🎆': ['🎇', '💥'], '🥳': ['😄', '🤩'], '🎈': ['🏮', '🍎'],
  '🪅': ['🎊', '🦙'], '✨': ['⭐', '💫'], '🎶': ['🎵', '🎼'], '👑': ['💍', '🎩'], '🐪': ['🐫', '🦙'],
  '🍬': ['🍭', '🍡'], '🏰': ['🏯', '⛪'], '💎': ['💍', '🔷'], '🥐': ['🥖', '🥯'], '🌙': ['🌛', '🌜'],
  '🧸': ['🐻', '🐨'], '📜': ['📃', '🗒️'], '🎺': ['🎷', '📯'],
};
const BUSCAR_MAYOR = 6;
const PENALIZACION = 3000;

const azar = <T>(lista: readonly T[]) => lista[Math.floor(Math.random() * lista.length)];

/** Elige objetivos: el del día primero y luego otros del tema */
function objetivos(p: Partida, n: number): string[] {
  const resto = barajar(p.dibujos.filter((d) => d !== p.objetivo));
  return [p.objetivo, ...resto].slice(0, n);
}

export function iniciar(cont: HTMLElement, p: Partida) {
  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const busca = document.createElement('div');
  busca.className = 'busca';
  const zona = document.createElement('div');
  cont.append(marcador, busca, zona);

  let terminado = false;
  let reloj = 0;

  const acierto = (el: HTMLElement, n: number) => {
    campana(523 * Math.pow(2, n / 12));
    el.classList.add('encuentra--bien');
  };
  const fallo = (el: HTMLElement) => {
    sonidos.fallo();
    el.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], 300);
  };

  /** Coloca dibujos sin que se pisen: uno por casilla de una rejilla, movido un poco al azar */
  function escena(dibujos: string[], columnas: number, filas: number, variar: boolean) {
    zona.innerHTML = '';
    zona.className = `escena escena--${p.nivel}`;
    zona.style.setProperty('--columnas', String(columnas));
    zona.style.setProperty('--filas', String(filas));
    // Que quepa entera en la pantalla, sin tener que bajar
    zona.style.width = '';
    const arriba = zona.getBoundingClientRect().top + window.scrollY;
    const alto = Math.max(320, window.innerHeight - arriba - 12);
    zona.style.width = `min(100%, ${Math.round((alto * columnas) / filas)}px)`;
    const casillas = barajar([...Array(columnas * filas).keys()]).slice(0, dibujos.length);
    return dibujos.map((d, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'escena__cosa';
      b.textContent = d;
      b.dataset.dibujo = d;
      b.setAttribute('aria-label', d);
      const c = casillas[i] % columnas;
      const f = Math.floor(casillas[i] / columnas);
      // Con margen en los bordes, para que ninguno quede medio cortado por el marco
      b.style.left = `${6 + ((c + 0.5 + (Math.random() - 0.5) * 0.35) / columnas) * 88}%`;
      b.style.top = `${5 + ((f + 0.5 + (Math.random() - 0.5) * 0.35) / filas) * 90}%`;
      if (variar) {
        b.style.rotate = `${(Math.random() - 0.5) * 120}deg`;
        b.style.scale = String(0.7 + Math.random() * 0.6);
      }
      zona.appendChild(b);
      return b;
    });
  }

  async function porRondas(rondas: number) {
    const lista = objetivos(p, rondas);
    for (let r = 0; r < rondas && !terminado; r++) {
      const objetivo = lista[r];
      marcador.textContent = '⭐'.repeat(r) + '·'.repeat(rondas - r);
      busca.innerHTML = `<span class="busca__texto">Busca</span><span class="busca__dibujo">${objetivo}</span>`;
      busca.animate([{ scale: 0.6 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });

      const otros = barajar(p.dibujos.filter((d) => d !== objetivo));
      let botones: HTMLButtonElement[];
      if (p.nivel === 'peque') {
        zona.innerHTML = '';
        zona.className = 'eleccion';
        botones = barajar([objetivo, ...otros.slice(0, 2)]).map((d) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'eleccion__cosa';
          b.textContent = d;
          b.dataset.dibujo = d;
          b.setAttribute('aria-label', d);
          zona.appendChild(b);
          return b;
        });
      } else {
        const relleno = barajar([...otros, ...TODOS.filter((d) => d !== objetivo && !otros.includes(d))]);
        botones = escena(barajar([objetivo, ...relleno.slice(0, 15)]), 4, 5, false);
      }

      await new Promise<void>((listo) => {
        const tocar = (e: Event) => {
          const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
          if (!b || !botones.includes(b) || terminado) return;
          if (b.dataset.dibujo === objetivo) {
            zona.removeEventListener('click', tocar);
            acierto(b, r);
            listo();
          } else {
            fallo(b);
          }
        };
        zona.addEventListener('click', tocar);
      });
      await esperar(800);
    }
    if (!terminado) {
      marcador.textContent = '⭐'.repeat(rondas);
      terminado = true;
      p.alGanar();
    }
  }

  function lista() {
    const buscar = objetivos(p, BUSCAR_MAYOR);
    // Cada buscado sale una sola vez; sus parecidos, dos veces cada uno; el resto, al azar
    const parecidos = buscar.flatMap((d) => PARECIDOS[d] ?? []).filter((d) => !buscar.includes(d));
    const relleno = TODOS.filter((d) => !buscar.includes(d));
    const cosas = [...buscar, ...parecidos, ...parecidos];
    while (cosas.length < 66) cosas.push(azar(relleno));

    busca.innerHTML = '';
    busca.classList.add('busca--lista');
    const fichas = buscar.map((d) => {
      const s = document.createElement('span');
      s.className = 'busca__ficha';
      s.textContent = d;
      busca.appendChild(s);
      return s;
    });
    // Después de la lista: la escena se ajusta al espacio que queda debajo
    escena(barajar(cosas.slice(0, 66)), 7, 10, true);

    let encontrados = 0;
    let castigo = 0;
    // La escena se ve desde el principio: el tiempo cuenta desde ya
    const inicio = Date.now();
    const pintar = () => {
      marcador.textContent = `⏱️ ${formatoTiempo(Date.now() - inicio + castigo)} · ${encontrados} de ${BUSCAR_MAYOR}`;
    };
    pintar();
    reloj = window.setInterval(pintar, 500);

    zona.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.escena__cosa');
      if (!b || terminado || b.classList.contains('encuentra--bien')) return;
      const i = buscar.indexOf(b.dataset.dibujo!);
      if (i >= 0) {
        encontrados++;
        acierto(b, encontrados);
        fichas[i].classList.add('busca__ficha--hecha');
        pintar();
        if (encontrados === buscar.length) {
          terminado = true;
          clearInterval(reloj);
          const ms = Date.now() - inicio + castigo;
          setTimeout(() => p.alGanar(ms), 800);
        }
      } else {
        castigo += PENALIZACION;
        fallo(b);
        const s = document.createElement('span');
        s.className = 'cae__etiqueta cae__etiqueta--mal';
        s.textContent = '+3 s';
        s.style.left = b.style.left;
        s.style.top = b.style.top;
        zona.appendChild(s);
        setTimeout(() => s.remove(), 700);
        pintar();
      }
    });
  }

  p.instrucciones(`encuentra.${p.nivel}`);
  if (p.nivel === 'mayor') lista();
  else void porRondas(p.nivel === 'peque' ? 4 : 5);

  return () => {
    terminado = true;
    clearInterval(reloj);
  };
}
