// Edición navidad: calendario del 13 de diciembre de 2026 al 6 de enero de 2027 (Reyes).
// nginx bloquea /navidad/dia/N hasta su fecha (hora de Madrid); el navegador solo lo muestra.

export type Juego =
  | 'memory'
  | 'puzle'
  | 'encuentra'
  | 'atrapa'
  | 'sombras'
  | 'simon'
  | 'laberinto'
  | 'palabras';

export type Nivel = 'peque' | 'mediano' | 'mayor';

export interface Dia {
  n: number;
  /** AAAA-MM-DD en hora de Madrid */
  fecha: string;
  juego: Juego;
  /** Juego ya programado (los demás muestran "en el taller de los elfos") */
  listo: boolean;
  titulo: string;
  emoji: string;
  /** Conjunto de dibujos del día (ver temas) */
  tema: keyof typeof temas;
}

/** Dibujos por tema. Al menos 12 para el memory de mayores. */
export const temas = {
  navidad: ['🎄', '🎅', '⛄', '🎁', '🦌', '🔔', '⭐', '🍪', '🧦', '🕯️', '🎀', '❄️'],
  invierno: ['⛄', '❄️', '🧣', '🧤', '☕', '🏔️', '🛷', '🐧', '🦉', '🌨️', '⛸️', '🔥'],
  fiesta: ['🍇', '🔔', '🎉', '🥂', '🕛', '🎊', '🎆', '🥳', '🎈', '🪅', '✨', '🎶'],
  reyes: ['👑', '🐪', '⭐', '🎁', '🍬', '🏰', '💎', '🥐', '🌙', '🧸', '📜', '🎺'],
} as const;

export const juegos: Record<Juego, { nombre: string; emoji: string }> = {
  memory: { nombre: 'Memory', emoji: '🃏' },
  puzle: { nombre: 'Puzle', emoji: '🧩' },
  encuentra: { nombre: 'Encuentra', emoji: '🔍' },
  atrapa: { nombre: 'Atrapa', emoji: '🧺' },
  sombras: { nombre: 'Sombras', emoji: '👤' },
  simon: { nombre: 'Campanas', emoji: '🔔' },
  laberinto: { nombre: 'Laberinto', emoji: '🌀' },
  palabras: { nombre: 'Palabras', emoji: '🔤' },
};

// Los nombres y emojis son lo que se ve; las claves (peque, mediano, mayor) se guardan en la API y
// en los navegadores, así que no cambiarlas.
export const niveles: Record<Nivel, { nombre: string; emoji: string; quien: string }> = {
  peque: { nombre: 'Muy fácil', emoji: '🐢', quien: 'Para los más pequeños, con ayuda' },
  mediano: { nombre: 'Fácil', emoji: '🚲', quien: 'Para los que ya cuentan' },
  mayor: { nombre: 'Normal', emoji: '🚀', quien: 'Con cronómetro, para el resto' },
};

const PRIMER_DIA = Date.UTC(2026, 11, 13);

function fechaDe(n: number): string {
  return new Date(PRIMER_DIA + (n - 1) * 86_400_000).toISOString().slice(0, 10);
}

// Orden provisional: los juegos que aún no están "listo" se pueden mover de día.
const plan: Array<[Juego, string, string, keyof typeof temas]> = [
  ['memory', 'Memory de Navidad', '🎄', 'navidad'], //           13 dic
  ['atrapa', 'Atrapa los copos', '❄️', 'invierno'], //           14 dic
  ['puzle', 'El puzle del árbol', '🎄', 'navidad'], //           15 dic
  ['encuentra', '¿Dónde está el reno?', '🦌', 'navidad'], //      16 dic
  ['simon', 'Las campanas', '🔔', 'navidad'], //                 17 dic
  ['sombras', 'Sombras de invierno', '⛄', 'invierno'], //       18 dic
  ['laberinto', 'El camino del trineo', '🛷', 'invierno'], //    19 dic
  ['palabras', 'Letras de Navidad', '🔤', 'navidad'], //         20 dic
  ['memory', 'Memory de invierno', '🐧', 'invierno'], //         21 dic
  ['atrapa', 'Atrapa los regalos', '🎁', 'navidad'], //          22 dic
  ['puzle', 'El puzle de Papá Noel', '🎅', 'navidad'], //        23 dic
  ['encuentra', 'Nochebuena', '🌙', 'navidad'], //               24 dic
  ['sombras', '¡Feliz Navidad!', '🎅', 'navidad'], //            25 dic
  ['laberinto', 'El laberinto de nieve', '❄️', 'invierno'], //   26 dic
  ['palabras', 'Palabras de invierno', '🧣', 'invierno'], //     27 dic
  ['puzle', 'El puzle del muñeco', '⛄', 'invierno'], //         28 dic
  ['memory', 'Memory de fiesta', '🎉', 'fiesta'], //             29 dic
  ['atrapa', 'Atrapa las uvas', '🍇', 'fiesta'], //              30 dic
  ['simon', 'Las campanadas', '🕛', 'fiesta'], //                31 dic
  ['encuentra', '¡Feliz Año Nuevo!', '🎆', 'fiesta'], //         1 ene
  ['sombras', 'Sombras de los Reyes', '🐪', 'reyes'], //         2 ene
  ['laberinto', 'El camino de los camellos', '🐪', 'reyes'], //  3 ene
  ['puzle', 'El puzle de la estrella', '⭐', 'reyes'], //        4 ene
  ['palabras', 'La carta a los Reyes', '📜', 'reyes'], //        5 ene
  ['memory', '¡Han llegado los Reyes!', '👑', 'reyes'], //       6 ene
];

const listos = new Set<Juego>(['memory', 'atrapa', 'puzle', 'encuentra', 'simon', 'sombras', 'laberinto', 'palabras']);

export const dias: Dia[] = plan.map(([juego, titulo, emoji, tema], i) => ({
  n: i + 1,
  fecha: fechaDe(i + 1),
  juego,
  listo: listos.has(juego),
  titulo,
  emoji,
  tema,
}));

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function fechaBonita(fecha: string): string {
  const [, m, d] = fecha.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
