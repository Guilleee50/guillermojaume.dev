// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://guillermojaume.dev',
  markdown: {
    shikiConfig: {
      // Fondo oscuro neutro, a juego con el tema zinc de la web
      theme: 'vitesse-dark',
    },
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Las fuentes, siempre como archivo: incrustadas (data:) las bloquea la CSP de nginx
      assetsInlineLimit: (archivo) => (archivo.endsWith('.woff2') ? false : undefined),
    },
  }
});