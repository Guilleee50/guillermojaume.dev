// Memory: encontrar las parejas.
//   peque   2 parejas, se enseñan al principio, sin tiempo
//   mediano 6 parejas
//   mayor   12 parejas, cronómetro y movimientos
import { barajar, esperar, sonidos, formatoTiempo, type Partida } from '../motor';

const PAREJAS = { peque: 2, mediano: 6, mayor: 12 } as const;
const COLUMNAS = { peque: 2, mediano: 3, mayor: 4 } as const;

export function iniciar(cont: HTMLElement, p: Partida) {
  const parejas = PAREJAS[p.nivel];
  const dibujos = barajar(p.dibujos).slice(0, parejas);
  const cartas = barajar([...dibujos, ...dibujos]);

  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const tablero = document.createElement('div');
  tablero.className = `memory memory--${p.nivel}`;
  tablero.style.setProperty('--columnas', String(COLUMNAS[p.nivel]));
  cont.append(marcador, tablero);

  let abiertas: HTMLButtonElement[] = [];
  let encontradas = 0;
  let movimientos = 0;
  let bloqueado = true;
  let inicio = 0;
  let reloj = 0;

  const pintarMarcador = () => {
    if (p.nivel === 'mayor') {
      const t = inicio ? Date.now() - inicio : 0;
      marcador.textContent = `⏱️ ${formatoTiempo(t)} · ${movimientos} movimientos`;
    } else {
      marcador.textContent = '⭐'.repeat(encontradas) + '·'.repeat(parejas - encontradas);
    }
  };

  const botones = cartas.map((dibujo, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'carta';
    b.dataset.dibujo = dibujo;
    b.setAttribute('aria-label', `Carta ${i + 1}`);
    b.innerHTML = `<span class="carta__dentro"><span class="carta__dorso" aria-hidden="true">🎁</span><span class="carta__cara" aria-hidden="true">${dibujo}</span></span>`;
    b.addEventListener('click', () => void tocar(b));
    tablero.appendChild(b);
    return b;
  });

  async function tocar(b: HTMLButtonElement) {
    if (bloqueado || b.classList.contains('carta--abierta')) return;
    if (p.nivel === 'mayor' && !inicio) {
      inicio = Date.now();
      reloj = window.setInterval(pintarMarcador, 500);
    }
    sonidos.toque();
    b.classList.add('carta--abierta');
    b.setAttribute('aria-label', b.dataset.dibujo ?? '');
    abiertas.push(b);
    if (abiertas.length < 2) return;

    movimientos++;
    const [a, c] = abiertas;
    abiertas = [];
    if (a.dataset.dibujo === c.dataset.dibujo) {
      encontradas++;
      a.classList.add('carta--pareja');
      c.classList.add('carta--pareja');
      a.disabled = c.disabled = true;
      sonidos.acierto();
      pintarMarcador();
      if (encontradas === parejas) {
        clearInterval(reloj);
        await esperar(600);
        p.alGanar(p.nivel === 'mayor' ? Date.now() - inicio : undefined);
      }
    } else {
      bloqueado = true;
      sonidos.fallo();
      await esperar(p.nivel === 'mayor' ? 800 : 1200);
      for (const x of [a, c]) {
        x.classList.remove('carta--abierta');
        x.setAttribute('aria-label', `Carta ${botones.indexOf(x) + 1}`);
      }
      bloqueado = false;
    }
    pintarMarcador();
  }

  p.instrucciones(
    {
      peque: 'Mira bien los dibujos. Luego se esconden. ¡Busca los dos que son iguales!',
      mediano: 'Toca dos regalos para ver qué hay dentro. ¡Encuentra todas las parejas!',
      mayor: 'Encuentra las 12 parejas lo más rápido que puedas. El tiempo empieza al tocar la primera carta.',
    }[p.nivel],
  );
  pintarMarcador();

  // Al principio se enseñan las cartas (más rato a los peques)
  const vista = { peque: 2500, mediano: 1500, mayor: 0 }[p.nivel];
  if (vista) {
    botones.forEach((b) => b.classList.add('carta--abierta'));
    setTimeout(() => {
      botones.forEach((b) => b.classList.remove('carta--abierta'));
      bloqueado = false;
    }, vista);
  } else {
    bloqueado = false;
  }

  return () => clearInterval(reloj);
}
