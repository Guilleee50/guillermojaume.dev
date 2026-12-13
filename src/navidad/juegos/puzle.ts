// Puzle: un dibujo del día cortado en piezas.
//   peque   4 piezas (2×2): se toca una pieza y vuela sola a su sitio
//   mediano 6 piezas (3×2): arrastrarlas a su sitio (o tocar pieza y luego hueco); con el dibujo de guía
//   mayor   16 piezas (4×4) revueltas en el tablero: tocar dos para cambiarlas; cronómetro desde
//           que se ve el tablero (antes, desde el primer toque: se podía estudiar sin que contara)
//           y siempre 15 cambios como mínimo (antes de 12 a 15 según la partida)
import { barajar, campana, sonidos, formatoTiempo, type Partida } from '../motor';

const REJILLA = { peque: [2, 2], mediano: [3, 2], mayor: [4, 4] } as const;
const LADO = 200; // px de cada pieza en el dibujo original

/** Orden al azar de un solo ciclo (algoritmo de Sattolo): ninguna pieza en su sitio y, como
 *  cada cambio coloca como mucho una pieza (dos el último), siempre hacen falta n - 1 cambios */
function unCiclo(n: number): number[] {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const FUENTE_EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';

/** Dibuja la escena del día en un canvas y la devuelve como imagen */
function dibujar(columnas: number, filas: number, protagonista: string, dibujos: readonly string[]): string {
  const ancho = columnas * LADO;
  const alto = filas * LADO;
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const g = c.getContext('2d')!;

  // Cielo de noche con un resplandor detrás del protagonista
  const cielo = g.createLinearGradient(0, 0, 0, alto);
  cielo.addColorStop(0, '#1d4e89');
  cielo.addColorStop(1, '#0b1d3a');
  g.fillStyle = cielo;
  g.fillRect(0, 0, ancho, alto);
  const brillo = g.createRadialGradient(ancho / 2, alto / 2, 0, ancho / 2, alto / 2, Math.min(ancho, alto) * 0.55);
  brillo.addColorStop(0, 'rgba(246,196,69,0.45)');
  brillo.addColorStop(1, 'rgba(246,196,69,0)');
  g.fillStyle = brillo;
  g.fillRect(0, 0, ancho, alto);

  // Estrellas
  g.fillStyle = '#fff';
  for (let i = 0; i < (ancho * alto) / 2500; i++) {
    g.globalAlpha = 0.3 + Math.random() * 0.6;
    g.beginPath();
    g.arc(Math.random() * ancho, Math.random() * alto * 0.75, 1 + Math.random() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Colinas de nieve
  g.fillStyle = '#e8f0fb';
  g.beginPath();
  g.ellipse(ancho * 0.25, alto * 1.05, ancho * 0.55, alto * 0.22, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f4f8ff';
  g.beginPath();
  g.ellipse(ancho * 0.8, alto * 1.08, ancho * 0.5, alto * 0.2, 0, 0, Math.PI * 2);
  g.fill();

  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // Un dibujo pequeño en cada casilla (las piezas se distinguen aunque no toquen al grande)
  const grande = Math.min(ancho, alto) * 0.62;
  const pequenos = barajar(dibujos.filter((d) => d !== protagonista));
  let k = 0;
  for (let f = 0; f < filas * 2; f++) {
    for (let col = 0; col < columnas * 2; col++) {
      const x = ((col + 0.5) * ancho) / (columnas * 2) + (Math.random() - 0.5) * 30;
      const y = ((f + 0.5) * alto) / (filas * 2) + (Math.random() - 0.5) * 30;
      if (Math.hypot(x - ancho / 2, y - alto / 2) < grande * 0.48) continue;
      if ((f + col) % 2 && columnas === 2) continue; // menos dibujos en el de los peques
      g.font = `${LADO * 0.26}px ${FUENTE_EMOJI}`;
      g.fillText(pequenos[k++ % pequenos.length], x, y);
    }
  }

  // El protagonista, grande en el centro
  g.font = `${grande}px ${FUENTE_EMOJI}`;
  g.fillText(protagonista, ancho / 2, alto / 2 + grande * 0.05);

  return c.toDataURL('image/png');
}

export function iniciar(cont: HTMLElement, p: Partida) {
  const [columnas, filas] = REJILLA[p.nivel];
  const total = columnas * filas;
  const imagen = dibujar(columnas, filas, p.objetivo, p.dibujos);

  cont.innerHTML = '';
  const marcador = document.createElement('div');
  marcador.className = 'marcador';
  const tablero = document.createElement('div');
  tablero.className = `puzle puzle--${p.nivel}`;
  // En el contenedor: los usan el tablero y las piezas de la bandeja
  cont.style.setProperty('--columnas', String(columnas));
  cont.style.setProperty('--filas', String(filas));
  cont.style.setProperty('--imagen', `url(${imagen})`);
  cont.append(marcador, tablero);

  let colocadas = 0;
  let inicio = 0;
  let reloj = 0;
  let movimientos = 0;
  let terminado = false;

  const pintar = () => {
    if (p.nivel === 'mayor') {
      marcador.textContent = `⏱️ ${formatoTiempo(inicio ? Date.now() - inicio : 0)} · ${movimientos} cambios`;
    } else {
      marcador.textContent = `🧩 ${colocadas} de ${total}`;
    }
  };

  function pieza(n: number): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pieza';
    b.dataset.n = String(n);
    b.setAttribute('aria-label', `Pieza ${n + 1}`);
    const c = n % columnas;
    const f = Math.floor(n / columnas);
    b.style.backgroundPosition = `${(c / (columnas - 1)) * 100}% ${(f / (filas - 1)) * 100}%`;
    return b;
  }

  function terminar() {
    terminado = true;
    clearInterval(reloj);
    tablero.classList.add('puzle--hecho');
    const ms = Date.now() - inicio; // al terminar, sin la animación
    setTimeout(() => p.alGanar(p.nivel === 'mayor' ? ms : undefined), 900);
  }

  /** Mueve la pieza a su hueco con una animación desde donde estaba */
  function encajar(b: HTMLButtonElement, hueco: HTMLElement) {
    const antes = b.getBoundingClientRect();
    b.classList.remove('pieza--elegida', 'pieza--arrastrando');
    b.style.removeProperty('left');
    b.style.removeProperty('top');
    b.style.removeProperty('width');
    b.style.removeProperty('height');
    hueco.appendChild(b);
    b.disabled = true;
    const despues = b.getBoundingClientRect();
    b.animate(
      [
        {
          transform: `translate(${antes.left - despues.left}px, ${antes.top - despues.top}px) scale(${antes.width / despues.width})`,
        },
        { transform: 'none' },
      ],
      { duration: 350, easing: 'cubic-bezier(.2,.8,.3,1.2)' },
    );
    colocadas++;
    campana(523 * Math.pow(2, colocadas / 12));
    pintar();
    if (colocadas === total) setTimeout(terminar, 350);
  }

  if (p.nivel === 'mayor') {
    // ---------- Intercambiar piezas dentro del tablero ----------
    const orden = unCiclo(total);
    const huecos = orden.map((n) => {
      const h = document.createElement('div');
      h.className = 'hueco';
      h.appendChild(pieza(n));
      tablero.appendChild(h);
      return h;
    });
    let elegida: HTMLButtonElement | null = null;

    const comprobar = () => {
      let bien = 0;
      huecos.forEach((h, i) => {
        const b = h.firstElementChild as HTMLButtonElement;
        const enSitio = Number(b.dataset.n) === i;
        b.classList.toggle('pieza--en-sitio', enSitio);
        if (enSitio) bien++;
      });
      return bien;
    };

    tablero.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.pieza');
      if (!b || terminado) return;
      if (!elegida) {
        elegida = b;
        b.classList.add('pieza--elegida');
        sonidos.toque();
        return;
      }
      if (elegida === b) {
        b.classList.remove('pieza--elegida');
        elegida = null;
        return;
      }
      const ha = elegida.parentElement!;
      const hb = b.parentElement!;
      ha.appendChild(b);
      hb.appendChild(elegida);
      elegida.classList.remove('pieza--elegida');
      elegida = null;
      movimientos++;
      const antes = colocadas;
      colocadas = comprobar();
      if (colocadas > antes) campana(523 * Math.pow(2, colocadas / 12));
      else sonidos.toque();
      pintar();
      if (colocadas === total) terminar();
    });
    comprobar();
    // El tablero se ve desde ya: el tiempo cuenta desde ya
    inicio = Date.now();
    reloj = window.setInterval(pintar, 500);
  } else {
    // ---------- Piezas en una bandeja y huecos con el dibujo de guía ----------
    const huecos = [...Array(total).keys()].map((n) => {
      const h = document.createElement('div');
      h.className = 'hueco hueco--guia';
      h.dataset.n = String(n);
      tablero.appendChild(h);
      return h;
    });
    const bandeja = document.createElement('div');
    bandeja.className = `bandeja bandeja--${p.nivel}`;
    cont.appendChild(bandeja);
    for (const n of barajar([...Array(total).keys()])) bandeja.appendChild(pieza(n));

    let elegida: HTMLButtonElement | null = null;
    const huecoDe = (b: HTMLButtonElement) => huecos[Number(b.dataset.n)];

    const fallar = (b: HTMLButtonElement) => {
      sonidos.fallo();
      b.animate([{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '0deg' }], 300);
    };

    if (p.nivel === 'peque') {
      // Tocar y vuela sola
      bandeja.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.pieza');
        if (b && !terminado) encajar(b, huecoDe(b));
      });
    } else {
      // Arrastrar con el dedo, o tocar pieza y después hueco
      bandeja.addEventListener('pointerdown', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.pieza');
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
            elegida?.classList.remove('pieza--elegida');
            elegida = null;
            const hueco = huecos[0].getBoundingClientRect();
            b.style.width = `${hueco.width}px`;
            b.style.height = `${hueco.height}px`;
            b.classList.add('pieza--arrastrando');
          }
          b.style.left = `${ev.clientX - dx}px`;
          b.style.top = `${ev.clientY - dy}px`;
        };
        const soltar = (ev: PointerEvent) => {
          b.removeEventListener('pointermove', mover);
          b.removeEventListener('pointerup', soltar);
          b.removeEventListener('pointercancel', soltar);
          if (!arrastrando) {
            // Fue un toque: elegirla
            elegida?.classList.remove('pieza--elegida');
            elegida = elegida === b ? null : b;
            elegida?.classList.add('pieza--elegida');
            if (elegida) sonidos.toque();
            return;
          }
          const debajo = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el.classList.contains('hueco'));
          if (debajo === huecoDe(b)) {
            encajar(b, huecoDe(b));
          } else {
            for (const prop of ['left', 'top', 'width', 'height']) b.style.removeProperty(prop);
            b.classList.remove('pieza--arrastrando');
            if (debajo) fallar(b);
          }
        };
        b.addEventListener('pointermove', mover);
        b.addEventListener('pointerup', soltar);
        b.addEventListener('pointercancel', soltar);
      });

      tablero.addEventListener('click', (e) => {
        const h = (e.target as HTMLElement).closest<HTMLElement>('.hueco');
        if (!h || !elegida || terminado || h.querySelector('.pieza')) return;
        if (h === huecoDe(elegida)) {
          encajar(elegida, h);
          elegida = null;
        } else {
          fallar(elegida);
        }
      });
    }
  }

  p.instrucciones(`puzle.${p.nivel}`);
  pintar();

  return () => clearInterval(reloj);
}
