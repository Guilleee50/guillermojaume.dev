import type { Lang } from '../i18n/content';

// Datos estructurados (schema.org) que leen los buscadores. Solo lo que ya dice la web.
const WEB = 'https://guillermojaume.dev';

/** Referencia corta al autor, para los posts */
export const autor = {
  '@type': 'Person',
  '@id': `${WEB}/#persona`,
  name: 'Guillermo Jaume Murciano',
  url: `${WEB}/`,
};

/** Ficha completa, para la portada */
export function persona(lang: Lang) {
  const es = lang === 'es';
  return {
    ...autor,
    jobTitle: es
      ? 'Técnico en Ciberseguridad y Desarrollador de Software'
      : 'Cybersecurity Technician and Software Developer',
    address: { '@type': 'PostalAddress', addressLocality: 'Barcelona', addressCountry: 'ES' },
    alumniOf: [
      { '@type': 'EducationalOrganization', name: 'Institut Tecnològic Barcelona' },
      { '@type': 'EducationalOrganization', name: 'Institut TIC de Barcelona' },
    ],
    knowsAbout: es
      ? ['Ciberseguridad', 'Hardening de Linux', 'Monitorización', 'Docker', 'Desarrollo web']
      : ['Cybersecurity', 'Linux hardening', 'Monitoring', 'Docker', 'Web development'],
    sameAs: ['https://github.com/Guilleee50', 'https://linkedin.com/in/guillermo-jaume-murciano'],
  };
}
