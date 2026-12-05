// Sombras: llevar cada dibujo a su sombra (arrastrándolo, o tocando el dibujo y luego la sombra).
//   peque   4 rondas: un dibujo y 2 sombras grandes
//   mediano 4 dibujos y sus 4 sombras
//   mayor   12 dibujos que se parecen de dos en dos (🐪/🐫, 🎄/🌲…), sombras giradas y 2 sombras
//           trampa que no son de nadie; cronómetro y cada fallo suma 5 s
import { barajar, campana, sonidos, formatoTiempo, esperar, type Partida } from '../motor';

// Parejas con sombras parecidas pero distinguibles aunque estén giradas
// (sin 🌛/🌜: girada, una luna es igual que la otra)
const PAREJAS: Array<[string, string]> = [
  ['🎄', '🌲'], ['⭐', '🌟'], ['🔔', '🛎️'], ['🐧', '🐦'], ['🧤', '🧦'], ['🦌', '🐐'], ['⛄', '☃️'],
  ['🍪', '🥠'], ['🎁', '📦'], ['🐪', '🐫'], ['👑', '🎩'], ['🥐', '🥖'], ['☕', '🍵'], ['🧸', '🐻'],
  ['🎺', '📯'], ['🕯️', '🪔'], ['🏰', '🏯'], ['🎅', '🤶'],
];
const PAREJAS_MAYOR = 6;
const TRAMPAS = 2;
const PENALIZACION = 5000;

export function iniciar(cont: HTMLElement, p: Partida) {
  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const sombras = document.createElement('div');
  sombras.className = `sombras sombras--${p.nivel}`;
  const bandeja = document.createElement('div');
  bandeja.className = `sombras__bandeja sombras__bandeja--${p.nivel}`;
  cont.append(marcador, sombras, bandeja);

  let terminado = false;
  let reloj = 0;
  let elegido: HTMLButtonElement | null = null;
  // Qué hacer cuando se suelta/elige un dibujo sobre una sombra
  let alSoltar: (dibujo: HTMLButtonElement, sombra: HTMLElement) => void = () => {};

  function pintarSombras(lista: string[], girar = false) {
    sombras.innerHTML = '';
    return lista.map((d) => {
      const s = document.createElement('div');
      s.className = 'sombra';
      s.dataset.dibujo = d;
      s.innerHTML = `<span class="sombra__forma" aria-hidden="true">${d}</span>`;
      if (girar) {
        const forma = s.firstElementChild as HTMLElement;
        forma.style.rotate = `${30 + Math.random() * 300}deg`; // nunca casi derecha
      }
      s.setAttribute('role', 'button');
      s.setAttribute('aria-label', 'Sombra');
      sombras.appendChild(s);
      return s;
    });
  }

  function pintarDibujos(lista: string[]) {
    bandeja.innerHTML = '';
    for (const d of lista) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sombras__dibujo';
      b.textContent = d;
      b.dataset.dibujo = d;
      b.setAttribute('aria-label', d);
      bandeja.appendChild(b);
    }
  }

  /** El dibujo entra en su sombra */
  function encajar(b: HTMLButtonElement, s: HTMLElement, n: number) {
    s.classList.add('sombra--hecha');
    s.querySelector('.sombra__forma')!.animate([{ scale: 1.4 }, { scale: 1 }], { duration: 400, easing: 'ease-out' });
    b.remove();
    campana(523 * Math.pow(2, n / 12));
  }

  function fallar(b: HTMLButtonElement) {
    sonidos.fallo();
    b.animate([{ rotate: '0deg' }, { rotate: '-12deg' }, { rotate: '12deg' }, { rotate: '0deg' }], 300);
  }

  // ---------- Arrastrar o tocar ----------

  bandeja.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.sombras__dibujo');
    if (!b || terminado) return;
    e.preventDefault();
    const r = b.getBoundingClientRect();
    const dx = e.clientX - r.left;
    const dy = e.clientY - r.top;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let arrastrando = false;
    b.setPointerCapture(e.pointerId);

    const mover = (ev: PointerEvent) => {
      if (!arrastrando && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      if (!arrastrando) {
        arrastrando = true;
        elegido?.classList.remove('sombras__dibujo--elegido');
        elegido = null;
        b.style.width = `${r.width}px`;
        b.style.height = `${r.height}px`;
        b.classList.add('sombras__dibujo--arrastrando');
      }
      b.style.left = `${ev.clientX - dx}px`;
      b.style.top = `${ev.clientY - dy}px`;
    };
    const soltar = (ev: PointerEvent) => {
      b.removeEventListener('pointermove', mover);
      b.removeEventListener('pointerup', soltar);
      b.removeEventListener('pointercancel', soltar);
      if (!arrastrando) {
        elegido?.classList.remove('sombras__dibujo--elegido');
        elegido = elegido === b ? null : b;
        elegido?.classList.add('sombras__dibujo--elegido');
        if (elegido) sonidos.toque();
        return;
      }
      for (const prop of ['left', 'top', 'width', 'height']) b.style.removeProperty(prop);
      b.classList.remove('sombras__dibujo--arrastrando');
      const s = document
        .elementsFromPoint(ev.clientX, ev.clientY)
        .find((el) => el.classList.contains('sombra') && !el.classList.contains('sombra--hecha')) as HTMLElement | undefined;
      if (s) alSoltar(b, s);
    };
    b.addEventListener('pointermove', mover);
    b.addEventListener('pointerup', soltar);
    b.addEventListener('pointercancel', soltar);
  });

  sombras.addEventListener('click', (e) => {
    const s = (e.target as HTMLElement).closest<HTMLElement>('.sombra');
    if (!s || !elegido || terminado || s.classList.contains('sombra--hecha')) return;
    const b = elegido;
    b.classList.remove('sombras__dibujo--elegido');
    elegido = null;
    alSoltar(b, s);
  });

  // ---------- Niveles ----------

  async function peque() {
    const rondas = 4;
    const lista = barajar(p.dibujos.filter((d) => d !== p.objetivo));
    const dibujos = [p.objetivo, ...lista].slice(0, rondas);
    for (let r = 0; r < rondas && !terminado; r++) {
      marcador.textContent = '⭐'.repeat(r) + '·'.repeat(rondas - r);
      const otro = lista.find((d) => d !== dibujos[r] && !dibujos.slice(0, r + 1).includes(d)) ?? lista[0];
      pintarSombras(barajar([dibujos[r], otro]));
      pintarDibujos([dibujos[r]]);
      await new Promise<void>((listo) => {
        alSoltar = (b, s) => {
          if (s.dataset.dibujo === b.dataset.dibujo) {
            encajar(b, s, r);
            listo();
          } else {
            fallar(b);
          }
        };
      });
      await esperar(900);
    }
    if (!terminado) {
      marcador.textContent = '⭐'.repeat(rondas);
      terminado = true;
      p.alGanar();
    }
  }

  function juntos(dibujos: string[], cronometro: boolean, trampas: string[] = []) {
    pintarSombras(barajar([...dibujos, ...trampas]), cronometro);
    pintarDibujos(barajar(dibujos));
    let hechos = 0;
    let castigo = 0;
    const inicio = Date.now();
    const pintar = () => {
      marcador.textContent = cronometro
        ? `⏱️ ${formatoTiempo(Date.now() - inicio + castigo)} · ${hechos} de ${dibujos.length}`
        : '⭐'.repeat(hechos) + '·'.repeat(dibujos.length - hechos);
    };
    pintar();
    if (cronometro) reloj = window.setInterval(pintar, 500);

    alSoltar = (b, s) => {
      if (s.dataset.dibujo === b.dataset.dibujo) {
        hechos++;
        encajar(b, s, hechos);
        pintar();
        if (hechos === dibujos.length) {
          terminado = true;
          clearInterval(reloj);
          const ms = Date.now() - inicio + castigo;
          setTimeout(() => p.alGanar(cronometro ? ms : undefined), 700);
        }
      } else {
        fallar(b);
        if (cronometro) {
          castigo += PENALIZACION;
          const t = document.createElement('span');
          t.className = 'sombras__castigo';
          t.textContent = `+${PENALIZACION / 1000} s`;
          s.appendChild(t);
          setTimeout(() => t.remove(), 700);
          pintar();
        }
      }
    };
  }

  p.instrucciones(`sombras.${p.nivel}`);
  if (p.nivel === 'peque') void peque();
  else if (p.nivel === 'mediano') {
    const otros = barajar(p.dibujos.filter((d) => d !== p.objetivo));
    juntos([p.objetivo, ...otros.slice(0, 3)], false);
  } else {
    const parejas = barajar(PAREJAS);
    // Trampas: un dibujo de cada una de otras parejas que no salen
    const trampas = parejas.slice(PAREJAS_MAYOR, PAREJAS_MAYOR + TRAMPAS).map((par) => barajar(par)[0]);
    juntos(parejas.slice(0, PAREJAS_MAYOR).flat(), true, trampas);
  }

  return () => {
    terminado = true;
    clearInterval(reloj);
  };
}
