// Atrapa: cosas que caen del cielo y hay que tocar antes de que lleguen al suelo.
//   peque   solo cae el dibujo del día, grande y despacio; atrapar 8 (los que se escapan no cuentan)
//   mediano caen también otros dibujos: atrapar 12 del día (tocar otro no resta)
//   mayor   atrapar 30 lo más rápido posible; tocar carbón suma 3 segundos. Caen por tandas de 7
//           (5 del día, 1 carbón, 1 de otros, en orden al azar) a un ritmo casi fijo: así todas
//           las partidas traen los mismos buenos y el tiempo depende de quien juega, no de la suerte
//           (con el azar de antes, un jugador perfecto tardaba de 17 a 22 s; ahora de 19 a 20 s)
import { barajar, campana, sonidos, formatoTiempo, type Partida } from '../motor';

interface Ajustes {
  meta: number;
  /** px por segundo (mín, máx) */
  velocidad: [number, number];
  /** ms entre una caída y la siguiente */
  cada: number;
  /** probabilidad de que caiga el dibujo del día */
  objetivo: number;
  tamano: string;
}

const AJUSTES: Record<Partida['nivel'], Ajustes> = {
  peque: { meta: 8, velocidad: [55, 75], cada: 1400, objetivo: 1, tamano: 'clamp(4rem, 22vw, 6rem)' },
  mediano: { meta: 12, velocidad: [90, 130], cada: 950, objetivo: 0.6, tamano: 'clamp(3rem, 16vw, 4.2rem)' },
  mayor: { meta: 30, velocidad: [170, 270], cada: 480, objetivo: 5 / 7, tamano: 'clamp(2.4rem, 13vw, 3.4rem)' },
};

const CARBON = '🪨';
/** Tanda del nivel mayor: qué cae, en orden al azar (5 de 7 ≈ el 72 % de antes) */
const TANDA_MAYOR = ['bueno', 'bueno', 'bueno', 'bueno', 'bueno', 'carbon', 'otro'] as const;
const PENALIZACION = 3000;

interface Cosa {
  el: HTMLButtonElement;
  y: number;
  v: number;
  bueno: boolean;
}

export function iniciar(cont: HTMLElement, p: Partida) {
  const a = AJUSTES[p.nivel];
  const otros = barajar(p.dibujos.filter((d) => d !== p.objetivo)).slice(0, 4);

  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const cielo = document.createElement('div');
  cielo.className = `cielo cielo--${p.nivel}`;
  cielo.style.setProperty('--tamano', a.tamano);
  cont.append(marcador, cielo);

  let atrapados = 0;
  let tiempo = 0; // ms de juego (se para si la pestaña no está visible)
  let castigo = 0;
  let ultimo = 0;
  let siguiente = 0;
  let fin = false;
  let raf = 0;
  const cosas = new Set<Cosa>();
  let tanda: Array<(typeof TANDA_MAYOR)[number]> = [];

  const pintar = () => {
    const cuenta = `${p.objetivo} ${atrapados} de ${a.meta}`;
    marcador.textContent =
      p.nivel === 'mayor' ? `⏱️ ${formatoTiempo(tiempo + castigo)} · ${cuenta}` : cuenta;
  };

  function soltar() {
    let dibujo: string;
    if (p.nivel === 'mayor') {
      if (!tanda.length) tanda = barajar(TANDA_MAYOR);
      const toca = tanda.pop();
      dibujo = toca === 'bueno' ? p.objetivo : toca === 'carbon' ? CARBON : otros[Math.floor(Math.random() * otros.length)];
    } else if (Math.random() < a.objetivo) dibujo = p.objetivo;
    else dibujo = otros[Math.floor(Math.random() * otros.length)];

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cae';
    el.textContent = dibujo;
    el.setAttribute('aria-label', dibujo === p.objetivo ? 'Atrapar' : 'No atrapar');
    // Posición horizontal en % (sin pegarse a los bordes)
    el.style.left = `${4 + Math.random() * 78}%`;
    const c: Cosa = {
      el,
      y: -80,
      v: a.velocidad[0] + Math.random() * (a.velocidad[1] - a.velocidad[0]),
      bueno: dibujo === p.objetivo,
    };
    // pointerdown: responde al primer contacto del dedo, sin esperar a levantarlo
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tocar(c, dibujo);
    });
    cielo.appendChild(el);
    cosas.add(c);
  }

  function quitar(c: Cosa) {
    cosas.delete(c);
    c.el.remove();
  }

  function etiqueta(c: Cosa, texto: string, clase: string) {
    const s = document.createElement('span');
    s.className = `cae__etiqueta ${clase}`;
    s.textContent = texto;
    s.style.left = c.el.style.left;
    s.style.top = `${c.y}px`;
    cielo.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }

  function tocar(c: Cosa, dibujo: string) {
    if (fin || !cosas.has(c)) return;
    if (c.bueno) {
      atrapados++;
      campana(523 * Math.pow(2, (atrapados % 8) / 12)); // cada vez un poco más agudo
      etiqueta(c, '+1', 'cae__etiqueta--bien');
      c.el.classList.add('cae--atrapado');
      cosas.delete(c);
      setTimeout(() => c.el.remove(), 250);
      pintar();
      if (atrapados >= a.meta) terminar();
    } else if (dibujo === CARBON) {
      castigo += PENALIZACION;
      sonidos.fallo();
      etiqueta(c, '+3 s', 'cae__etiqueta--mal');
      cielo.classList.remove('cielo--temblor');
      void cielo.offsetWidth; // reiniciar la animación
      cielo.classList.add('cielo--temblor');
      quitar(c);
      pintar();
    } else {
      sonidos.fallo();
      c.el.classList.add('cae--no');
      setTimeout(() => c.el.classList.remove('cae--no'), 300);
    }
  }

  function terminar() {
    fin = true;
    cancelAnimationFrame(raf);
    for (const c of cosas) c.el.classList.add('cae--fuera');
    setTimeout(() => p.alGanar(p.nivel === 'mayor' ? tiempo + castigo : undefined), 700);
  }

  function paso(ahora: number) {
    if (fin) return;
    const dt = ultimo ? Math.min(ahora - ultimo, 100) : 0; // si la pestaña se oculta, no salta
    ultimo = ahora;
    tiempo += dt;
    siguiente -= dt;
    if (siguiente <= 0) {
      soltar();
      // Con cronómetro, ritmo casi fijo (±15 %); sin él, más variado (±30 %)
      const variacion = p.nivel === 'mayor' ? 0.15 : 0.3;
      siguiente = a.cada * (1 - variacion + Math.random() * 2 * variacion);
    }
    const alto = cielo.clientHeight;
    for (const c of cosas) {
      c.y += (c.v * dt) / 1000;
      c.el.style.transform = `translateY(${c.y}px)`;
      if (c.y > alto) quitar(c);
    }
    if (p.nivel === 'mayor') pintar();
    raf = requestAnimationFrame(paso);
  }

  // El cielo ocupa lo que queda de pantalla, con el suelo siempre a la vista
  const ajustarAltura = () => {
    const arriba = cielo.getBoundingClientRect().top + window.scrollY;
    cielo.style.height = `${Math.max(300, window.innerHeight - arriba - 16)}px`;
  };

  p.instrucciones(`atrapa.${p.nivel}`);
  pintar();
  ajustarAltura();
  window.addEventListener('resize', ajustarAltura);
  raf = requestAnimationFrame(paso);

  return () => {
    fin = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', ajustarAltura);
  };
}
