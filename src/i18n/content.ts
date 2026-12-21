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
      intro: 'Desarrollador que se pasó a la <span class="text-zinc-100 font-medium">ciberseguridad</span>: sé cómo se construye el software, y eso me ayuda a protegerlo.',
      highlights: [
        '<span class="text-zinc-100 font-medium">Software en producción</span> en Inetum: Mobile World Congress y recetas electrónicas.',
        '<span class="text-zinc-100 font-medium">Homelab propio</span>: publico mis webs sin abrir puertos y vigilo cada acceso.',
        '<span class="text-zinc-100 font-medium">IA en el día a día</span>: desarrollo y opero todo con Claude Code, con permisos mínimos.',
      ],
      info: [
        { key: 'loc', value: 'Barcelona, España' },
        { key: 'lang', value: 'ES · CA · EN (B1)' },
        { key: 'edu', value: 'DAM · Ciberseg · Ing. Inf.' },
        { key: 'focus', value: 'Blue Team · DevSecOps' },
        { key: 'ai', value: 'Claude Code · LLMs' },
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
              text: 'Aplicación web fullstack para reservar salas de reuniones, exhibida en el Mobile World Congress (MWC).',
              tech: ['C#', 'Angular', 'MySQL'],
            },
            {
              text: 'Evolución y mantenimiento del SIRE, el sistema de recetas electrónicas: alta criticidad y gran volumen de datos.',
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
            'Servidor Debian con 15 contenedores Docker que publica mis webs sin abrir puertos. SSH solo con clave, ufw, fail2ban, 50 reglas de alerta con avisos a Discord y copias cifradas en dos destinos. Contado paso a paso en el blog.',
          tech: ['Debian', 'Docker', 'Cloudflare Tunnel', 'Tailscale', 'Prometheus', 'Loki', 'Grafana'],
          tags: ['Ciberseguridad', 'Infraestructura'],
          links: [{ kind: 'post', href: '/blog/asegurando-mi-homelab' }],
        },
        {
          name: 'Secure the Box',
          description:
            'Plataforma de entrenamiento SOC, proyecto final en equipo de 2: hice la web, la API y la base de datos. Flags firmadas con HMAC que caducan a los 30 minutos, 2FA con TOTP y bloqueo tras 5 intentos fallidos.',
          tech: ['Python', 'Django', 'DRF', 'TailwindCSS', 'MariaDB', 'Nginx', 'Gunicorn'],
          tags: ['Ciberseguridad', 'Full Stack'],
          links: [
            { kind: 'post', href: '/blog/secure-the-box' },
            { kind: 'github', href: 'https://github.com/Guilleee50/secure-the-box-web' },
          ],
        },
        {
          name: 'diademoto',
          description:
            'Herramientas para motoristas de Barcelona: lluvia hora a hora en 17 zonas y avisos en el móvil (en pruebas). Modelo elegido midiendo un año contra Meteocat: detecta el 91 % de las horas de lluvia.',
          tech: ['Astro', 'TypeScript', 'Node', 'SQLite', 'nginx', 'Docker'],
          tags: ['Web', 'Full Stack'],
          links: [
            { kind: 'post', href: '/blog/motobrief-llueve-para-ir-en-moto' },
            { kind: 'site', href: 'https://diademoto.com' },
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
          title: 'Seguridad y sistemas',
          items: [
            'Linux/Debian, hardening (SSH, ufw, fail2ban)',
            'Docker, nginx, Cloudflare Tunnel, Tailscale',
            'Hacking ético: OSINT y explotación de vulnerabilidades web',
          ],
        },
        {
          title: 'Monitorización y detección',
          items: [
            'Prometheus, Loki, Grafana',
            'Reglas de alerta sobre métricas y logs',
          ],
        },
        {
          title: 'Desarrollo',
          items: [
            'Python/Django, Java, C#/Angular, TypeScript/Astro',
            'SQL, Git, CI/CD',
            'IA aplicada con Claude Code',
          ],
        },
        {
          title: 'Normativa',
          items: [
            'ISO 27001, ENS, NIS2',
            'RGPD, OWASP ASVS',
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
      form: {
        title: 'Escríbeme aquí',
        name: 'Nombre',
        email: 'Email',
        emailHint: 'opcional',
        emailPlaceholder: 'para poder responderte',
        message: 'Mensaje',
        send: 'Enviar mensaje',
        sending: 'Enviando…',
        checking: 'Comprobando que no eres un robot…',
        sent: '¡Recibido! Te contesto lo antes posible.',
        sentNoEmail: '¡Recibido, gracias!',
        privacy: 'Me llega por Discord. Se guarda en mi servidor 90 días y después se borra.',
        errors: {
          nombre: 'Escribe tu nombre.',
          email: 'Ese email no parece válido.',
          texto: 'El mensaje debe tener entre 10 y 2000 caracteres.',
          lleno: 'Ahora mismo llegan demasiados mensajes. Prueba en un rato o escríbeme por email.',
          otro: 'No se ha podido enviar. Prueba en un rato o escríbeme por email.',
        },
        or: 'O por otro canal',
      },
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
      intro: 'Developer turned <span class="text-zinc-100 font-medium">cybersecurity</span> specialist: I know how software is built, and that helps me protect it.',
      highlights: [
        '<span class="text-zinc-100 font-medium">Production software</span> at Inetum: Mobile World Congress and e-prescriptions.',
        '<span class="text-zinc-100 font-medium">My own homelab</span>: I host my websites without open ports and monitor every login.',
        '<span class="text-zinc-100 font-medium">AI every day</span>: I build and run everything with Claude Code, with least privilege.',
      ],
      info: [
        { key: 'loc', value: 'Barcelona, Spain' },
        { key: 'lang', value: 'ES · CA · EN (B1)' },
        { key: 'edu', value: 'DAM · Cybersec · Comp. Eng.' },
        { key: 'focus', value: 'Blue Team · DevSecOps' },
        { key: 'ai', value: 'Claude Code · LLMs' },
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
              text: 'Full-stack web app for booking meeting rooms, showcased at the Mobile World Congress (MWC).',
              tech: ['C#', 'Angular', 'MySQL'],
            },
            {
              text: 'Development and maintenance of SIRE, the e-prescription system: high criticality and large data volumes.',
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
            'Debian server running 15 Docker containers that serves my websites with no open ports. Key-only SSH, ufw, fail2ban, 50 alert rules with alerts to Discord and encrypted backups to two destinations. Documented step by step on the blog.',
          tech: ['Debian', 'Docker', 'Cloudflare Tunnel', 'Tailscale', 'Prometheus', 'Loki', 'Grafana'],
          tags: ['Cybersecurity', 'Infrastructure'],
          links: [{ kind: 'post', href: '/blog/asegurando-mi-homelab' }],
        },
        {
          name: 'Secure the Box',
          description:
            'SOC training platform, final project in a team of 2: I built the web app, API and database. HMAC-signed flags that expire after 30 minutes, TOTP 2FA and lockout after 5 failed attempts.',
          tech: ['Python', 'Django', 'DRF', 'TailwindCSS', 'MariaDB', 'Nginx', 'Gunicorn'],
          tags: ['Cybersecurity', 'Full Stack'],
          links: [
            { kind: 'post', href: '/blog/secure-the-box' },
            { kind: 'github', href: 'https://github.com/Guilleee50/secure-the-box-web' },
          ],
        },
        {
          name: 'diademoto',
          description:
            'Tools for motorbike riders in Barcelona: hourly rain forecast for 17 areas and phone alerts (in beta). Forecast model chosen by measuring a full year against Meteocat: it detects 91% of rainy hours.',
          tech: ['Astro', 'TypeScript', 'Node', 'SQLite', 'nginx', 'Docker'],
          tags: ['Web', 'Full Stack'],
          links: [
            { kind: 'post', href: '/blog/motobrief-llueve-para-ir-en-moto' },
            { kind: 'site', href: 'https://diademoto.com' },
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
          title: 'Security and systems',
          items: [
            'Linux/Debian, hardening (SSH, ufw, fail2ban)',
            'Docker, nginx, Cloudflare Tunnel, Tailscale',
            'Ethical hacking: OSINT and web vulnerability exploitation',
          ],
        },
        {
          title: 'Monitoring and detection',
          items: [
            'Prometheus, Loki, Grafana',
            'Alert rules on metrics and logs',
          ],
        },
        {
          title: 'Development',
          items: [
            'Python/Django, Java, C#/Angular, TypeScript/Astro',
            'SQL, Git, CI/CD',
            'Applied AI with Claude Code',
          ],
        },
        {
          title: 'Compliance',
          items: [
            'ISO 27001, ENS (Spanish National Security Framework), NIS2',
            'GDPR, OWASP ASVS',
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
      form: {
        title: 'Write to me here',
        name: 'Name',
        email: 'Email',
        emailHint: 'optional',
        emailPlaceholder: 'so I can reply',
        message: 'Message',
        send: 'Send message',
        sending: 'Sending…',
        checking: 'Checking you are not a robot…',
        sent: 'Received! I will get back to you as soon as I can.',
        sentNoEmail: 'Received, thank you!',
        privacy: 'It reaches me on Discord. It is kept on my server for 90 days and then deleted.',
        errors: {
          nombre: 'Please enter your name.',
          email: 'That email does not look valid.',
          texto: 'The message must be between 10 and 2000 characters.',
          lleno: 'Too many messages right now. Try again later or email me.',
          otro: 'It could not be sent. Try again later or email me.',
        },
        or: 'Or another way',
      },
    },
  },
} as const;

export type Content = typeof content.es;
