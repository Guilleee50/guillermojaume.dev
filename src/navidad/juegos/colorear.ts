// Dibujos para colorear (nivel peque de Palabras). Cada zona que se pinta lleva class="zona";
// los detalles (ojos, botones…) van con class="detalle" y no se pintan. Zonas grandes: dedos de 2 años.

const TRAZO = 'stroke="#1a1a1a" stroke-width="3" stroke-linejoin="round"';

const arbol = `
<svg viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg">
  <polygon class="zona" ${TRAZO} points="100,8 110,32 136,33 116,48 123,72 100,58 77,72 84,48 64,33 90,32"/>
  <polygon class="zona" ${TRAZO} points="100,58 145,110 55,110"/>
  <polygon class="zona" ${TRAZO} points="100,92 160,160 40,160"/>
  <polygon class="zona" ${TRAZO} points="100,138 180,212 20,212"/>
  <rect class="zona" ${TRAZO} x="82" y="212" width="36" height="32" rx="3"/>
  <circle class="zona" ${TRAZO} cx="82" cy="140" r="13"/>
  <circle class="zona" ${TRAZO} cx="124" cy="186" r="13"/>
  <circle class="zona" ${TRAZO} cx="70" cy="195" r="11"/>
</svg>`;

const muneco = `
<svg viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg">
  <circle class="zona" ${TRAZO} cx="100" cy="190" r="52"/>
  <circle class="zona" ${TRAZO} cx="100" cy="112" r="38"/>
  <circle class="zona" ${TRAZO} cx="100" cy="58" r="30"/>
  <rect class="zona" ${TRAZO} x="66" y="80" width="68" height="18" rx="8"/>
  <rect class="zona" ${TRAZO} x="112" y="88" width="16" height="40" rx="6"/>
  <rect class="zona" ${TRAZO} x="72" y="6" width="56" height="26" rx="4"/>
  <rect class="zona" ${TRAZO} x="58" y="30" width="84" height="10" rx="4"/>
  <polygon class="zona" ${TRAZO} points="100,56 134,64 100,70"/>
  <circle class="detalle" cx="89" cy="50" r="4"/>
  <circle class="detalle" cx="111" cy="50" r="4"/>
  <circle class="detalle" cx="100" cy="118" r="4"/>
  <circle class="detalle" cx="100" cy="176" r="5"/>
  <circle class="detalle" cx="100" cy="200" r="5"/>
</svg>`;

const corona = `
<svg viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg">
  <polygon class="zona" ${TRAZO} points="100,6 107,22 125,23 111,34 116,51 100,41 84,51 89,34 75,23 93,22"/>
  <polygon class="zona" ${TRAZO} points="22,170 22,80 62,128"/>
  <polygon class="zona" ${TRAZO} points="62,128 100,64 138,128"/>
  <polygon class="zona" ${TRAZO} points="138,128 178,80 178,170"/>
  <polygon class="zona" ${TRAZO} points="22,170 62,128 138,128 178,170"/>
  <rect class="zona" ${TRAZO} x="18" y="170" width="164" height="40" rx="6"/>
  <circle class="zona" ${TRAZO} cx="55" cy="190" r="12"/>
  <circle class="zona" ${TRAZO} cx="100" cy="190" r="12"/>
  <circle class="zona" ${TRAZO} cx="145" cy="190" r="12"/>
  <rect class="zona" ${TRAZO} x="40" y="214" width="120" height="28" rx="6"/>
</svg>`;

/** Dibujo según el tema del día */
export const dibujosColorear: Record<string, string> = {
  navidad: arbol,
  invierno: muneco,
  fiesta: arbol,
  reyes: corona,
};

export const COLORES = ['#e23b3b', '#2fa34f', '#f6c445', '#2f6fd6', '#f28cc0', '#8b5a2b'];
