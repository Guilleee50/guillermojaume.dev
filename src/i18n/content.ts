export type Lang = 'es' | 'en';

export const content = {
  es: {
    nav: {
      links: [
        { href: '/#about', label: 'Sobre mí' },
        { href: '/#projects', label: 'Proyectos' },
        { href: '/blog', label: 'Blog' },
        { href: '/#trajectory', label: 'Trayectoria' },
        { href: '/#skills', label: 'Habilidades' },
        { href: '/#contact', label: 'Contacto' },
      ],
      switcherLabel: 'EN',
      switcherHref: '/en',
    },
    blog: {
      tag: '// blog',
      title: 'Blog',
      intro: 'Notas sobre ciberseguridad, mi homelab y lo que voy aprendiendo por el camino.',
      empty: 'Todavía no hay posts publicados.',
      readMore: 'Leer post',
      back: '← Volver al blog',
      otherLangNote: '',
      dateLocale: 'es-ES',
      toc: 'Índice',
      filterLabel: 'Filtrar por tema',
      filterButton: 'Filtrar',
      filterAll: 'Todos',
    },
    hero: {
      prompt: '$ whoami',
      promptNavidad: '$ git commit -m "feliz navidad 🎄"',
      subtitle: 'Técnico en Ciberseguridad & Desarrollador de Software',
      downloadCV: 'Descargar CV',
      cvHref: '/cv.pdf',
      blog: 'Leer el blog',
      blogHref: '/blog',
      contact: 'Contacto',
    },
    latest: {
      title: 'Últimos posts',
      all: 'Ver los {n} posts',
      allHref: '/blog',
    },
    trajectory: {
      tag: '// trayectoria',
      title: 'Trayectoria',
    },
    about: {
      tag: '// sobre mí',
      title: 'Sobre mí',
      paragraphs: [
        'Soy un <span class="text-zinc-100 font-medium">Técnico Superior en DAM</span> con experiencia real en desarrollo de software corporativo y especializado en <span class="text-zinc-100 font-medium">Ciberseguridad</span>. He participado en proyectos de alta visibilidad como el <span class="text-zinc-100 font-medium">Mobile World Congress</span> y en sistemas críticos del sector sanitario.',
        'Mi enfoque es diferenciador: traigo la perspectiva de desarrollador al mundo de la seguridad, lo que me permite entender y proteger infraestructuras, aplicaciones y entornos cloud de forma integral. Lo pongo en práctica en mi propio <span class="text-zinc-100 font-medium">homelab</span>, donde alojo mis webs y documento en el blog cómo lo aseguro y lo vigilo. Actualmente curso el <span class="text-zinc-100 font-medium">Grado en Ingeniería Informática</span> en la UOC.',
        'Busco mi primera oportunidad en el sector de la ciberseguridad, especialmente en roles donde pueda combinar mi base técnica en desarrollo con las capacidades ofensivas y defensivas que estoy adquiriendo.',
      ],
      info: [
        { key: 'loc', value: 'Barcelona, España' },
        { key: 'lang', value: 'ES · CA · EN (B1)' },
        { key: 'edu', value: 'DAM · Ciberseg · Ing. Inf.' },
        { key: 'focus', value: 'Blue Team · DevSecOps' },
        { key: 'status', value: 'open to work', accent: true },
      ],
    },
    experience: {
      tag: '// experiencia',
      title: 'Experiencia',
      items: [
        {
          company: 'Inetum',
          role: 'Desarrollador de Software',
          type: 'Prácticas FP Dual',
          start: 'Sep 2023',
          end: 'May 2024',
          location: 'Barcelona',
          bullets: [
            {
              text: 'Desarrollo fullstack de aplicación web corporativa para gestión de salas de reuniones, presentada y exhibida en el Mobile World Congress (MWC).',
              tech: ['C#', 'Angular', 'MySQL'],
            },
            {
              text: 'Desarrollo evolutivo y mantenimiento del Sistema Informático de Recetas Electrónicas (SIRE), proyecto de alta criticidad y gran volumen de datos en el sector sanitario.',
              tech: ['Java'],
            },
          ],
        },
      ],
    },
    projects: {
      tag: '// proyectos',
      title: 'Proyectos',
      linkLabels: {
        github: 'Código en GitHub',
        site: 'Ver la web',
        post: 'Leer en el blog',
      },
      items: [
        {
          name: 'Homelab',
          description:
            'Servidor casero con Debian que aloja mis webs sin abrir puertos en el router. SSH solo con clave, firewall y fail2ban, contenedores sin privilegios, acceso remoto por VPN y monitorización con alertas de seguridad (logins SSH, sudo fallido, baneos) a Discord. Documentado paso a paso en el blog.',
          tech: ['Debian', 'Docker', 'Cloudflare Tunnel', 'Tailscale', 'Prometheus', 'Loki', 'Grafana'],
          tags: ['Ciberseguridad', 'Infraestructura'],
          links: [{ kind: 'post', href: '/blog/asegurando-mi-homelab' }],
        },
        {
          name: 'Secure the Box',
          description:
            'Plataforma interactiva de entrenamiento SOC con mecánicas CTF. Autenticación de dos factores con TOTP y CAPTCHA, defensa anti-fuerza bruta, flags firmados con HMAC-SHA256, puntuación en tiempo real y leaderboard global.',
          tech: ['Python', 'Django', 'DRF', 'TailwindCSS', 'MariaDB', 'Nginx', 'Gunicorn'],
          tags: ['Ciberseguridad', 'Full Stack'],
          links: [{ kind: 'github', href: 'https://github.com/Guilleee50/secure-the-box-web' }],
        },
        {
          name: 'Motobrief',
          description:
            '¿Llueve para ir en moto? Previsión de lluvia hora a hora en Barcelona con datos de Open-Meteo. Sin backend propio: nginx reenvía una consulta fija y la guarda en caché. Alojada en mi homelab.',
          tech: ['Astro', 'TypeScript', 'nginx', 'Docker'],
          tags: ['Web'],
          links: [
            { kind: 'site', href: 'https://motobrief.es' },
            { kind: 'github', href: 'https://github.com/Guilleee50/motobrief.es' },
          ],
        },
      ],
    },
    skills: {
      tag: '// habilidades',
      title: 'Habilidades Técnicas',
      items: [
        {
          title: 'Seguridad de Sistemas',
          items: [
            'Hardening de Linux: SSH, ufw, fail2ban',
            'Actualizaciones automáticas y reinicios controlados',
            'Contenedores con mínimo privilegio',
            'Acceso remoto sin abrir puertos (Tailscale, Cloudflare Tunnel)',
          ],
        },
        {
          title: 'Monitorización & Detección',
          items: [
            'Métricas y logs con Prometheus, Loki y Grafana',
            'Alertas de seguridad sobre logs (SSH, sudo, fail2ban)',
            'Sondas externas y vigilancia del propio sistema de alertas',
          ],
        },
        {
          title: 'Desarrollo Seguro & DevSecOps',
          items: [
            'Estándares ASVS',
            'Prevención de inyección y gestión de sesiones',
            'CI/CD y automatización de despliegues',
            'Sistemas de control de versiones',
          ],
        },
        {
          title: 'Hacking Ético & Seguridad Ofensiva',
          items: [
            'OSINT pasivo y activo',
            'Análisis y explotación de vulnerabilidades web',
          ],
        },
        {
          title: 'Desarrollo & Cloud',
          items: ['Java · C# · Angular · Python · TypeScript', 'MySQL · MariaDB', 'AWS · Docker · nginx'],
        },
        {
          title: 'Normativa & Compliance',
          items: [
            'ISO 27001 (SGSI) · ENS · Directiva NIS',
            'RGPD y Privacidad por Diseño',
          ],
        },
      ],
    },
    education: {
      tag: '// formación',
      title: 'Formación',
      statusLabels: {
        current: 'En curso',
        upcoming: 'Próximamente',
      },
      items: [
        {
          degree: 'Grado en Ingeniería Informática',
          institution: 'Universitat Oberta de Catalunya (UOC)',
          dates: 'Sep 2026 – actualidad',
          status: 'current' as const,
        },
        {
          degree: 'Curso de Especialización en Ciberseguridad',
          institution: 'Institut Tecnològic Barcelona',
          dates: 'Sep 2025 – Jun 2026',
          status: 'completed' as const,
        },
        {
          degree: 'Grado Superior en Desarrollo de Aplicaciones Multiplataforma (DAM)',
          institution: 'Institut TIC de Barcelona',
          dates: 'Sep 2022 – Jun 2024',
          status: 'completed' as const,
        },
      ],
    },
    contact: {
      tag: '// contacto',
      title: 'Contacto',
      description:
        'Busco mi primera oportunidad en ciberseguridad. Si tienes un rol interesante o simplemente quieres hablar, escríbeme.',
      footer: 'Diseñado y construido por Guillermo Jaume Murciano · Barcelona',
    },
  },

  en: {
    nav: {
      links: [
        { href: '/en/#about', label: 'About' },
        { href: '/en/#projects', label: 'Projects' },
        { href: '/en/blog', label: 'Blog' },
        { href: '/en/#trajectory', label: 'Background' },
        { href: '/en/#skills', label: 'Skills' },
        { href: '/en/#contact', label: 'Contact' },
      ],
      switcherLabel: 'ES',
      switcherHref: '/',
    },
    blog: {
      tag: '// blog',
      title: 'Blog',
      intro: 'Notes on cybersecurity, my homelab and what I learn along the way.',
      empty: 'No posts in English yet.',
      readMore: 'Read post',
      back: '← Back to the blog',
      otherLangNote: 'For now, posts are written in Spanish:',
      dateLocale: 'en-GB',
      toc: 'Contents',
      filterLabel: 'Filter by topic',
      filterButton: 'Filter',
      filterAll: 'All',
    },
    hero: {
      prompt: '$ whoami',
      promptNavidad: '$ git commit -m "merry christmas 🎄"',
      subtitle: 'Cybersecurity Technician & Software Developer',
      downloadCV: 'Download CV',
      cvHref: '/cv-en.pdf',
      blog: 'Read the blog',
      blogHref: '/en/blog',
      contact: 'Contact',
    },
    latest: {
      title: 'Latest posts',
      all: 'See all {n} posts',
      allHref: '/en/blog',
    },
    trajectory: {
      tag: '// background',
      title: 'Background',
    },
    about: {
      tag: '// about',
      title: 'About me',
      paragraphs: [
        'I\'m a <span class="text-zinc-100 font-medium">Higher Technician in Multiplatform Application Development (DAM)</span> with proven experience in corporate software development and specialized in <span class="text-zinc-100 font-medium">Cybersecurity</span>. I\'ve participated in high-visibility projects such as the <span class="text-zinc-100 font-medium">Mobile World Congress</span> and in critical healthcare systems.',
        'My approach is distinctive: I bring a developer\'s perspective to the security world, allowing me to understand and protect infrastructure, applications, and cloud environments comprehensively. I put it into practice in my own <span class="text-zinc-100 font-medium">homelab</span>, where I host my websites and document on the blog how I secure and monitor it. I\'m currently studying a <span class="text-zinc-100 font-medium">Computer Engineering degree</span> at UOC.',
        "I'm looking for my first opportunity in cybersecurity, particularly in roles where I can combine my technical development background with the offensive and defensive skills I'm building.",
      ],
      info: [
        { key: 'loc', value: 'Barcelona, Spain' },
        { key: 'lang', value: 'ES · CA · EN (B1)' },
        { key: 'edu', value: 'DAM · Cybersec · Comp. Eng.' },
        { key: 'focus', value: 'Blue Team · DevSecOps' },
        { key: 'status', value: 'open to work', accent: true },
      ],
    },
    experience: {
      tag: '// experience',
      title: 'Experience',
      items: [
        {
          company: 'Inetum',
          role: 'Software Developer',
          type: 'FP Dual Internship',
          start: 'Sep 2023',
          end: 'May 2024',
          location: 'Barcelona',
          bullets: [
            {
              text: 'Full-stack development of a corporate web application for meeting room management, presented and showcased at the Mobile World Congress (MWC).',
              tech: ['C#', 'Angular', 'MySQL'],
            },
            {
              text: 'Evolutionary development and maintenance of the Electronic Prescription Information System (SIRE), a high-criticality project handling large volumes of healthcare data.',
              tech: ['Java'],
            },
          ],
        },
      ],
    },
    projects: {
      tag: '// projects',
      title: 'Projects',
      linkLabels: {
        github: 'Code on GitHub',
        site: 'Visit the website',
        post: 'Read on the blog (in Spanish)',
      },
      items: [
        {
          name: 'Homelab',
          description:
            'Home server running Debian that hosts my websites without opening any ports on the router. Key-only SSH, firewall and fail2ban, unprivileged containers, remote access over VPN, and monitoring with security alerts (SSH logins, failed sudo, bans) sent to Discord. Documented step by step on the blog.',
          tech: ['Debian', 'Docker', 'Cloudflare Tunnel', 'Tailscale', 'Prometheus', 'Loki', 'Grafana'],
          tags: ['Cybersecurity', 'Infrastructure'],
          links: [{ kind: 'post', href: '/blog/asegurando-mi-homelab' }],
        },
        {
          name: 'Secure the Box',
          description:
            'Interactive SOC training platform with CTF mechanics. Two-factor authentication with TOTP and CAPTCHA, brute-force defense, HMAC-SHA256 signed flags, real-time scoring, and a global leaderboard.',
          tech: ['Python', 'Django', 'DRF', 'TailwindCSS', 'MariaDB', 'Nginx', 'Gunicorn'],
          tags: ['Cybersecurity', 'Full Stack'],
          links: [{ kind: 'github', href: 'https://github.com/Guilleee50/secure-the-box-web' }],
        },
        {
          name: 'Motobrief',
          description:
            'Is it going to rain on my ride? Hour-by-hour rain forecast for Barcelona using Open-Meteo data. No backend of its own: nginx forwards a fixed query and caches it. Hosted on my homelab.',
          tech: ['Astro', 'TypeScript', 'nginx', 'Docker'],
          tags: ['Web'],
          links: [
            { kind: 'site', href: 'https://motobrief.es' },
            { kind: 'github', href: 'https://github.com/Guilleee50/motobrief.es' },
          ],
        },
      ],
    },
    skills: {
      tag: '// skills',
      title: 'Technical Skills',
      items: [
        {
          title: 'Systems Security',
          items: [
            'Linux hardening: SSH, ufw, fail2ban',
            'Automatic updates and controlled reboots',
            'Least-privilege containers',
            'Remote access without open ports (Tailscale, Cloudflare Tunnel)',
          ],
        },
        {
          title: 'Monitoring & Detection',
          items: [
            'Metrics and logs with Prometheus, Loki and Grafana',
            'Security alerts on logs (SSH, sudo, fail2ban)',
            'External probes and watching the alerting system itself',
          ],
        },
        {
          title: 'Secure Development & DevSecOps',
          items: [
            'ASVS standards',
            'Injection prevention & session management',
            'CI/CD and deployment automation',
            'Version control systems',
          ],
        },
        {
          title: 'Ethical Hacking & Offensive Security',
          items: [
            'Passive and active OSINT',
            'Web vulnerability analysis & exploitation',
          ],
        },
        {
          title: 'Development & Cloud',
          items: ['Java · C# · Angular · Python · TypeScript', 'MySQL · MariaDB', 'AWS · Docker · nginx'],
        },
        {
          title: 'Regulatory & Compliance',
          items: [
            'ISO 27001 (ISMS) · ENS · NIS Directive',
            'GDPR and Privacy by Design',
          ],
        },
      ],
    },
    education: {
      tag: '// education',
      title: 'Education',
      statusLabels: {
        current: 'In progress',
        upcoming: 'Upcoming',
      },
      items: [
        {
          degree: 'Computer Engineering Degree',
          institution: 'Universitat Oberta de Catalunya (UOC)',
          dates: 'Sep 2026 – present',
          status: 'current' as const,
        },
        {
          degree: 'Cybersecurity Specialization Certificate',
          institution: 'Institut Tecnològic Barcelona',
          dates: 'Sep 2025 – Jun 2026',
          status: 'completed' as const,
        },
        {
          degree: 'Higher Certificate in Multiplatform App Development (DAM)',
          institution: 'Institut TIC de Barcelona',
          dates: 'Sep 2022 – Jun 2024',
          status: 'completed' as const,
        },
      ],
    },
    contact: {
      tag: '// contact',
      title: 'Contact',
      description:
        "I'm looking for my first opportunity in cybersecurity. If you have an interesting role or just want to chat, get in touch.",
      footer: 'Designed and built by Guillermo Jaume Murciano · Barcelona',
    },
  },
} as const;

export type Content = typeof content.es;
