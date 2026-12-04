// Campanas: cuatro campanas de colores con su nota.
//   peque   se enciende una campana y hay que tocarla (las demás también suenan, sin fallo); 8 veces
//   mediano escuchar y repetir: 4 rondas de 2, 2, 3 y 3 notas; si falla, se repite la misma
//   mayor   la melodía crece de 3 a 8 notas, cada vez más rápida; cronómetro y cada fallo suma 5 s
import { barajar, campana, esperar, sonidos, formatoTiempo, type Partida } from '../motor';

// Do, mi, sol, do agudo: suenan bien en cualquier orden
const NOTAS = [523.25, 659.25, 783.99, 1046.5];
const COLORES = ['rojo', 'verde', 'azul', 'oro'];
const PENALIZACION = 5000;

export function iniciar(cont: HTMLElement, p: Partida) {
  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const estado = document.createElement('p');
  estado.className = 'campanas__estado';
  const tablero = document.createElement('div');
  tablero.className = `campanas campanas--${p.nivel}`;
  cont.append(marcador, estado, tablero);

  let terminado = false;
  let reloj = 0;
  // Quién puede tocar ahora y qué hacer con cada toque
  let alTocar: ((i: number) => void) | null = null;

  const campanas = NOTAS.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `campana campana--${COLORES[i]}`;
    b.textContent = '🔔';
    b.setAttribute('aria-label', `Campana ${COLORES[i]}`);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (terminado || !alTocar) return;
      alTocar(i);
    });
    tablero.appendChild(b);
    return b;
  });

  /** Enciende una campana y la hace sonar */
  async function sonar(i: number, ms = 450) {
    campana(NOTAS[i]);
    campanas[i].classList.add('campana--luz');
    await esperar(ms);
    campanas[i].classList.remove('campana--luz');
  }

  async function tocarMelodia(melodia: number[], ms: number) {
    alTocar = null;
    tablero.classList.add('campanas--escucha');
    estado.textContent = '👂 Escucha…';
    await esperar(500);
    for (const i of melodia) {
      if (terminado) return;
      await sonar(i, ms);
      await esperar(ms * 0.35);
    }
    tablero.classList.remove('campanas--escucha');
    estado.textContent = '👆 ¡Te toca!';
  }

  /** Espera a que repitan la melodía. Devuelve true si la aciertan entera */
  function repetir(melodia: number[]): Promise<boolean> {
    return new Promise((listo) => {
      let n = 0;
      alTocar = (i) => {
        void sonar(i, 250);
        if (i !== melodia[n]) {
          alTocar = null;
          sonidos.fallo();
          tablero.animate([{ translate: '0' }, { translate: '-8px' }, { translate: '8px' }, { translate: '0' }], 300);
          listo(false);
          return;
        }
        n++;
        if (n === melodia.length) {
          alTocar = null;
          listo(true);
        }
      };
    });
  }

  const azar = () => Math.floor(Math.random() * NOTAS.length);

  /** Botón para empezar a escuchar (así no se pisa con las instrucciones habladas) */
  function botonEmpezar(): Promise<void> {
    return new Promise((listo) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'boton boton--grande boton--oro campanas__empezar';
      b.textContent = '👂 ¡Empezar!';
      b.addEventListener('click', () => {
        b.remove();
        listo();
      });
      estado.textContent = '';
      estado.appendChild(b);
    });
  }

  async function peque() {
    const meta = 8;
    let hechas = 0;
    let anterior = -1;
    while (hechas < meta && !terminado) {
      marcador.textContent = '⭐'.repeat(hechas) + '·'.repeat(meta - hechas);
      let i = azar();
      if (i === anterior) i = (i + 1) % NOTAS.length;
      anterior = i;
      campanas.forEach((c, k) => c.classList.toggle('campana--brilla', k === i));
      estado.textContent = '👆 ¡Toca la que brilla!';
      await new Promise<void>((listo) => {
        alTocar = (k) => {
          void sonar(k, 250);
          if (k === i) {
            alTocar = null;
            listo();
          }
        };
      });
      campanas[i].classList.remove('campana--brilla');
      hechas++;
      await esperar(400);
    }
    if (!terminado) {
      marcador.textContent = '⭐'.repeat(meta);
      terminado = true;
      p.alGanar();
    }
  }

  async function mediano() {
    const largos = [2, 2, 3, 3];
    await botonEmpezar();
    for (let r = 0; r < largos.length && !terminado; r++) {
      marcador.textContent = '⭐'.repeat(r) + '·'.repeat(largos.length - r);
      // Sin la misma nota dos veces seguidas: más fácil de seguir
      const melodia: number[] = [];
      while (melodia.length < largos[r]) {
        const i = azar();
        if (i !== melodia.at(-1)) melodia.push(i);
      }
      for (;;) {
        await tocarMelodia(melodia, 600);
        if (terminado) return;
        if (await repetir(melodia)) break;
        estado.textContent = '¡Casi! Escucha otra vez…';
        await esperar(1000);
      }
      campana(1318.5);
      await esperar(700);
    }
    if (!terminado) {
      marcador.textContent = '⭐'.repeat(largos.length);
      terminado = true;
      p.alGanar();
    }
  }

  async function mayor() {
    const melodia = barajar([0, 1, 2, 3]).slice(0, 2);
    let castigo = 0;
    let inicio = 0;
    const pintar = () => {
      const t = inicio ? Date.now() - inicio + castigo : 0;
      marcador.textContent = `⏱️ ${formatoTiempo(t)} · ${Math.max(melodia.length, 3)} de 8 notas`;
    };
    pintar();
    await botonEmpezar();
    inicio = Date.now();
    reloj = window.setInterval(pintar, 500);
    while (melodia.length < 8 && !terminado) {
      melodia.push(azar());
      if (melodia.length < 3) continue;
      pintar();
      const ms = 520 - melodia.length * 35; // más rápida cuanto más larga
      for (;;) {
        await tocarMelodia(melodia, ms);
        if (terminado) return;
        if (await repetir(melodia)) break;
        castigo += PENALIZACION;
        estado.textContent = '❌ +5 s. Escucha otra vez…';
        pintar();
        await esperar(1000);
      }
      await esperar(500);
    }
    if (!terminado) {
      terminado = true;
      clearInterval(reloj);
      p.alGanar(Date.now() - inicio + castigo);
    }
  }

  p.instrucciones(`simon.${p.nivel}`);
  void { peque, mediano, mayor }[p.nivel]();

  return () => {
    terminado = true;
    alTocar = null;
    clearInterval(reloj);
  };
}
