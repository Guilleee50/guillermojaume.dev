// Encuentra: buscar un dibujo entre otros.
//   peque   4 rondas: elegir entre 3 dibujos grandes el que es igual al de arriba
//   mediano 5 rondas: encontrarlo en una escena con 16 dibujos
//   mayor   encontrar 5 dibujos de una lista en una escena con 44, en cualquier orden; cronómetro
import { barajar, campana, esperar, sonidos, formatoTiempo, type Partida } from '../motor';
import { temas } from '../dias';

// Todos los dibujos de todos los temas, para rellenar las escenas
const TODOS = [...new Set(Object.values(temas).flat())];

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
      b.style.left = `${((c + 0.5 + (Math.random() - 0.5) * 0.35) / columnas) * 100}%`;
      b.style.top = `${((f + 0.5 + (Math.random() - 0.5) * 0.35) / filas) * 100}%`;
      if (variar) {
        b.style.rotate = `${(Math.random() - 0.5) * 50}deg`;
        b.style.scale = String(0.8 + Math.random() * 0.45);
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
    const buscar = objetivos(p, 5);
    // El resto, sin ninguno de los buscados (cada buscado sale una sola vez)
    const relleno = TODOS.filter((d) => !buscar.includes(d));
    const cosas = [...buscar];
    while (cosas.length < 44) cosas.push(azar(relleno));
    escena(barajar(cosas), 6, 8, true);

    busca.innerHTML = '';
    busca.classList.add('busca--lista');
    const fichas = buscar.map((d) => {
      const s = document.createElement('span');
      s.className = 'busca__ficha';
      s.textContent = d;
      busca.appendChild(s);
      return s;
    });

    let encontrados = 0;
    // La escena se ve desde el principio: el tiempo cuenta desde ya
    const inicio = Date.now();
    const pintar = () => {
      marcador.textContent = `⏱️ ${formatoTiempo(Date.now() - inicio)} · ${encontrados} de 5`;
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
          const ms = Date.now() - inicio;
          setTimeout(() => p.alGanar(ms), 800);
        }
      } else {
        fallo(b);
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
