export const PROFILE = {
  name: 'Sandesh Dahal',
  role: 'Software Engineer & Systems Architect',
  location: 'Kathmandu, Nepal',
  timezone: 'Asia/Kathmandu',
  yearsExp: '3+',
  email: 'hello@dahalsandesh.com.np',
  github: 'https://github.com/dahalsandesh',
  linkedin: 'https://linkedin.com/in/sandesh-dahal-56b910255/',
  x: 'https://x.com/dAHAL__sANDESH',
  resumePath: './assets/Resume_Sandesh_Dahal.pdf',
  portrait: './assets/images/prof.png',
  mural: './assets/images/himalaya-banner.jpg',
};

// Accurate & NDA-safe (client name deliberately omitted).
export const EXPERIENCE = [
  {
    company: 'Virtuosway Software Pvt. Ltd.',
    parent: 'Subsidiary of EeposIT (US)',
    role: 'Software Engineer',
    period: 'Full-Time · Current',
    note: 'Preceded by Software Engineering Internship',
    summary:
      'Building production enterprise platforms for both domestic and international clients — spanning multi-tenant HR systems, dairy supply-chain ERP, and a large-scale workforce management platform for a Canadian / North American enterprise client (under NDA).',
    highlights: [
      'Currently contributing to a Canadian & international enterprise workforce management platform (scheduling, shift orchestration, labor compliance — client name under NDA)',
      'Engineered core modules across KishanCare (Dairy Management + Enterprise ERP, kishancare.com) covering milk collection, Fat/SNF pricing, inventory, and accounting',
      'Built a complete multi-tenant HRMS suite: assets, attendance, GPS geofencing, salary/payroll, onboarding, interview pipeline, and internal AI chatbot',
      'PostgreSQL multi-schema isolation, granular RBAC, and Dockerized deployments behind Nginx on cloud Linux servers',
    ],
    links: [{ label: 'kishancare.com', url: 'https://kishancare.com' }],
  },
  {
    company: 'Independent Engineering',
    parent: 'Freelance & Commissioned Work',
    role: 'Full-Stack, Web & Android Engineer',
    period: '3+ Years',
    note: 'Client websites, custom software & end-to-end products',
    summary:
      'Taking on commissioned client websites, freelance engineering contracts, and independent software builds — from discovery and UI implementation to APIs, databases, custom domains, cloud hosting, and ongoing maintenance.',
    highlights: [
      'Commissioned client websites & e-commerce — launched production storefronts including IT Shop Pvt. Ltd. (itshop.com.np: Next.js catalog, brand/category filters, compare & wishlist, custom domain on Vercel) alongside business & landing sites with SEO, analytics, and DNS/SSL setup',
      'Freelance web apps & SaaS systems — custom booking, retail POS, and multi-tenant operations platforms (SportsConnectPro, PharmacyPulse, PasalOS) with role-based access, QR/credit billing, Cloudflare R2 storage, and CI/CD pipelines',
      'Backend, database & deployment consulting — PostgreSQL multi-tenant architecture, REST API integrations, RBAC hardening, query tuning, and Linux / Docker / Nginx / Cloudflare Workers hosting',
      'Mobile & hardware prototypes — signed Kotlin Android companion apps (GPS geofencing, CameraX scanning) and DriveCockpit (ELM327 OBD-II telemetry & ESP32 CAN bridge)',
    ],
    links: [
      { label: 'itshop.com.np', url: 'https://itshop.com.np' },
      { label: 'sportsconnectpro.vercel.app', url: 'https://sportsconnectpro.vercel.app' },
      { label: 'pharmacypulse.vercel.app', url: 'https://pharmacypulse.vercel.app' },
      { label: 'pasal-os.workers.dev', url: 'https://pasal-os.dahalsandesh55.workers.dev' },
    ],
  },
];

// Clean authentic visuals only — real DriveCockpit screenshot + cohesive Himalayan palette cards (zero garbled AI mockups).
export const PROJECTS = [
  {
    id: 'workforce-na',
    name: 'Enterprise Workforce Platform',
    kicker: 'Canada / North America · International · NDA',
    summary:
      'Flagship Canadian-based, North American & international workforce management system engineered through Virtuosway / EeposIT (US) — handling complex shift scheduling, labor rules, and high-reliability operations at scale.',
    image: './assets/images/workforce-na.jpg',
    tags: ['North America', 'Shift Scheduling', 'Labor Compliance', 'Multi-Region', 'High Reliability', 'NDA'],
    architecture:
      'Production-critical enterprise scheduling and workforce orchestration powering international teams — strict permission boundaries, automated overtime/rest-gap constraints, and predictable release engineering. Client name withheld under NDA.',
    repoUrl: '',
    liveUrl: '',
  },
  {
    id: 'drivecockpit',
    name: 'DriveCockpit',
    kicker: 'Android & Vehicle Hardware',
    summary:
      'Low-glare Android car launcher built for a real Ford EcoSport head unit — live ELM327 v1.5 OBD-II telemetry, thermal warnings, offline voice co-pilot, and optional ESP32 CAN bridge.',
    image: './assets/images/drivecockpit.png',
    tags: ['Kotlin', 'ELM327 OBD-II', 'ESP32 CAN', 'Offline Voice'],
    architecture:
      'Streams noisy vehicle PID frames over Bluetooth/CAN, smooths needle physics at 60fps, triggers night-safe danger thresholds, and executes quantized voice prompts offline.',
    repoUrl: 'https://github.com/dahalsandesh/drive-cockpit',
    liveUrl: '',
  },
  {
    id: 'hrms',
    name: 'Multi-Tenant HRMS Suite',
    kicker: 'Virtuosway / EeposIT',
    summary:
      'Full employee-lifecycle platform with asset custody, GPS-geofenced attendance, payroll & salary runs, onboarding, interview management, and an embedded AI assistant.',
    image: './assets/images/hrms-suite.jpg',
    tags: ['PostgreSQL', 'RBAC', 'GPS Geofencing', 'Payroll', 'Onboarding', 'AI Chatbot'],
    architecture:
      'Single modular backend enforcing hard tenant boundaries and role hierarchies across recruitment, onboarding, shift attendance, asset tracking, salary computation, and conversational HR assistance.',
    repoUrl: '',
    liveUrl: '',
  },
  {
    id: 'kishcare',
    name: 'KishanCare — Dairy & ERP',
    kicker: 'Virtuosway / EeposIT',
    summary:
      'Industry ERP built around real dairy operations: daily milk collection, Fat/SNF lab-based rate calculation, supplier settlements, cold-chain inventory, and billing.',
    image: './assets/images/kishcare-dairy.jpg',
    tags: ['Dairy ERP', 'Fat / SNF Pricing', 'Inventory', 'PostgreSQL', 'Docker / Nginx'],
    architecture:
      'Connects field collection logs directly to quality-adjusted farmer payouts, stock ledgers, and multi-department ERP reporting.',
    repoUrl: '',
    liveUrl: 'https://kishancare.com',
  },
  {
    id: 'pharmacypulse',
    name: 'PharmacyPulse',
    kicker: 'SaaS + Android Companion',
    summary:
      'Multi-tenant pharmacy POS & ERP supporting loose-tablet dispensing, FEFO batch tracking, supplier credit ledgers, DDA prescription registers, and spotty networks.',
    image: './assets/images/pharmacypulse.png',
    tags: ['React', 'Node.js', 'MongoDB', 'Kotlin Android', 'Cloudflare R2', 'Render'],
    architecture:
      'Strict pharmacyId tenant scoping, integer paisa arithmetic, two-level SaaS entitlements, R2 document storage, anti-mock GPS clock-in, and permanent GitHub Actions APK signing.',
    repoUrl: 'https://github.com/dahalsandesh/PharmacyPulse',
    liveUrl: 'https://pharmacypulse.vercel.app',
  },
  {
    id: 'sportsconnectpro',
    name: 'SportsConnectPro',
    kicker: 'Full-Stack Booking Platform',
    summary:
      'Multi-venue sports booking engine handling real-time time-slot locks, dynamic peak/off-peak pricing, team reservations, and zero double-booking guarantees.',
    image: './assets/images/sportsconnectpro.png',
    tags: ['Slot Locks', 'Peak Pricing', 'React', 'Node.js', 'REST API'],
    architecture:
      'Atomic booking validation preventing concurrent race conditions on overlapping courts/turfs, dynamic hourly pricing tiers, and separate frontend & API services.',
    repoUrl: 'https://github.com/dahalsandesh/SportsConnectPro',
    liveUrl: 'https://sportsconnectpro.vercel.app',
  },
  {
    id: 'pasalos',
    name: 'PasalOS',
    kicker: 'Edge Retail POS',
    summary:
      'Keyboard-first retail point-of-sale platform featuring estimate billing, dynamic QR payments, stock tracking, and Cloudflare R2 media storage.',
    image: './assets/images/pasalos.png',
    tags: ['Cloudflare Workers', 'React', 'Node.js', 'R2', 'QR Payments'],
    architecture:
      'Global edge SPA delivery paired with a persistent API, R2 asset bucket, and resilient checkout flows built for local internet conditions.',
    repoUrl: 'https://github.com/dahalsandesh/pasal-os',
    liveUrl: 'https://pasal-os.dahalsandesh55.workers.dev',
  },
  {
    id: 'pg-core',
    name: 'Postgres & RBAC Core Lab',
    kicker: 'Systems & Security',
    summary:
      'Three open-source engineering repos covering schema-isolated multi-tenancy, RBAC policy enforcement, and PostgreSQL work_mem disk-spill benchmarking.',
    image: './assets/images/pg-core.jpg',
    tags: ['PostgreSQL', 'RBAC-Guardian', 'Multi-Tenant Core', 'Benchmarks'],
    architecture:
      'Reusable patterns built to surface query memory spills, missing indexes, and authorization drift before production load hits.',
    repoUrl: 'https://github.com/dahalsandesh/pg-memory-spill-benchmarker',
    liveUrl: '',
  },
  {
    id: 'pocketdev',
    name: 'Pocket Developer & Sangalo',
    kicker: 'Mobile Linux & Offline-First',
    summary:
      'Turns any everyday Android phone into a working Linux & AI coding workstation — used to engineer and compile Sangalo, an offline Nepali household companion, entirely on-device.',
    image: './assets/images/pocket-dev.jpg',
    tags: ['Android', 'Linux CLI', 'Automation', 'Offline-First'],
    architecture:
      'Lightweight containerized workflow enabling full code editing, networking, and APK compilation without a desktop laptop or constant internet.',
    repoUrl: 'https://github.com/dahalsandesh/pocket-developer',
    liveUrl: '',
  },
];

export const STACK = [
  { label: 'Backend & Data', items: 'Node.js, Express, PostgreSQL, MongoDB, Multi-Tenant Schemas, REST APIs' },
  { label: 'Frontend', items: 'React, Next.js, Vite, TypeScript, Tailwind CSS, Design Systems' },
  { label: 'Mobile & Hardware', items: 'Android Kotlin, CameraX Barcode, GPS Geofencing, ELM327 OBD-II, ESP32 CAN' },
  { label: 'Cloud & Delivery', items: 'Cloudflare Workers & R2, Docker, Nginx, AWS EC2, Render, Vercel, GitHub Actions' },
];
