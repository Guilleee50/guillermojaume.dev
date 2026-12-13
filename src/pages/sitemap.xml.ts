/**
 * Mapa del sitio para los buscadores (/sitemap.xml), generado en cada build: portada y blog en los
 * dos idiomas (con su equivalente en el otro, hreflang) y cada post con su fecha.
 * Las URL son las canónicas del Layout (con barra final). /navidad no sale: es privada.
 */
import type { APIRoute } from 'astro';
import { getPosts } from '../lib/blog';

interface Entrada {
  ruta: string;
  fecha?: Date;
  /** Misma página en cada idioma */
  idiomas?: { es: string; en: string };
}

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = async ({ site }) => {
  const url = (ruta: string) => escapar(new URL(ruta, site).href);
  const posts = await getPosts();
  const ultimoPost = posts[0]?.data.date;
  const portada = { es: '/', en: '/en/' };
  const blog = { es: '/blog/', en: '/en/blog/' };

  const entradas: Entrada[] = [
    { ruta: '/', idiomas: portada },
    { ruta: '/en/', idiomas: portada },
    { ruta: '/blog/', fecha: ultimoPost, idiomas: blog },
    { ruta: '/en/blog/', fecha: ultimoPost, idiomas: blog },
    ...posts.map((p) => ({ ruta: `/blog/${p.id}/`, fecha: p.data.date })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entradas
  .map((e) =>
    [
      '  <url>',
      `    <loc>${url(e.ruta)}</loc>`,
      e.fecha && `    <lastmod>${e.fecha.toISOString().slice(0, 10)}</lastmod>`,
      e.idiomas && `    <xhtml:link rel="alternate" hreflang="es" href="${url(e.idiomas.es)}"/>`,
      e.idiomas && `    <xhtml:link rel="alternate" hreflang="en" href="${url(e.idiomas.en)}"/>`,
      e.idiomas && `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(e.idiomas.es)}"/>`,
      '  </url>',
    ]
      .filter(Boolean)
      .join('\n'),
  )
  .join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
