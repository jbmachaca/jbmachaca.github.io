// Genera data/config.json inicial (hash de admin y grupo PEVOEX cifrado).
// Uso: ADMIN_PASS=xxxxx PEVOEX_PIN=xxxxxx node tools/crear-config.mjs
import { writeFileSync } from 'node:fs';
import { makeHash, seal, unseal, verifyHash } from '../assets/crypto.js';

const pass = process.env.ADMIN_PASS, pin = process.env.PEVOEX_PIN;
if (!pass || !/^\d{4,8}$/.test(pin || '')) throw new Error('Define ADMIN_PASS y PEVOEX_PIN (4 a 8 dígitos).');
const LT = 'https://ugc.production.linktr.ee/';
const pevoexItems = [
  { id: 'l-sangabriel-1', type: 'link', title: 'Claude Artifact', desc: '', url: 'https://claude.ai/artifact/XbRnXbRYRQMaYiyQjNzT7q', thumb: LT + '20d55b16-104d-4790-b0dc-94d39e557c6f_claude-ogimage.png' },
];
const cfg = {
  version: 1,
  updated: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' }),
  profile: {
    name: 'Johann Machaca',
    handle: '@CostosyProductividad',
    role: 'Ingeniero de Minas · Costos y Productividad',
    bio: 'Tableros, reportes y herramientas para medir y mejorar la productividad de las operaciones mineras.',
    location: 'Tacna, Perú',
    avatar: LT + '7fc4523f-0962-4695-ad0d-4d51cda588cc_untitled.png',
  },
  socials: [
    { id: 's-wa', type: 'whatsapp', label: 'WhatsApp', value: '51931689073' },
    { id: 's-li', type: 'linkedin', label: 'LinkedIn', value: 'https://www.linkedin.com/in/johannmachaca/' },
  ],
  items: [
    { id: 'g-pevoex', type: 'group', title: 'PEVOEX - SAN GABRIEL', desc: 'Tableros y reportes internos del proyecto San Gabriel. Acceso restringido.', thumb: '', locked: true, pinLength: pin.length, vault: await seal({ items: pevoexItems }, pin) },
    { id: 'l-flota', type: 'link', title: 'Logística de Flota', desc: 'Control de la logística de la flota de equipos.', url: 'https://claude.ai/artifact/Y5V7erajep6ZdjomVD1pzy', thumb: LT + '776d95f2-6c90-41a4-830e-8d8e76e46005_2415300f80d52913666b2a9857e4ac31.webp', featured: false },
  ],
  admin: { user: 'Admin', ...(await makeHash(`admin:${pass}`)) },
};
// comprobaciones
if (!(await verifyHash(`admin:${pass}`, cfg.admin))) throw new Error('hash');
if (!(await unseal(cfg.items[0].vault, pin))) throw new Error('vault');
if (await unseal(cfg.items[0].vault, '000000')) throw new Error('vault abierto con PIN falso');
writeFileSync(new URL('../data/config.json', import.meta.url), JSON.stringify(cfg, null, 2) + '\n');
console.log('ok');
