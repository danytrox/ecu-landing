// Editor schema: fields, labels and hints for every content file.
// Mirrors content/*.json and what build.mjs renders, grouped into sections for the sidebar.
export type Widget = 'string' | 'text' | 'color' | 'select' | 'object' | 'list';

export interface Field {
  name: string;
  label: string;
  widget: Widget;
  hint?: string;
  /** Technical field: only shown with "Opciones avanzadas" on. */
  advanced?: boolean;
  /** object: start closed */
  collapsed?: boolean;
  /** object / list of objects */
  fields?: Field[];
  /** list of plain texts: label of each item */
  itemLabel?: string;
  /** list: minimum number of items */
  min?: number;
  /** list of objects: field used as each item's title */
  summary?: string;
  pattern?: [string, string];
  /** select: allowed values */
  options?: { value: string; label: string }[];
}

export interface Section {
  id: string;
  label: string;
  description?: string;
  /** Top-level key the section edits; undefined = fields live at the file root. */
  key?: string;
  fields: Field[];
  advanced?: boolean;
  /** Anchor on the live page, for "Ver en la página". */
  anchor?: string;
}

export interface Page {
  id: string;
  label: string;
  path: string;
  /** Live URL path of the page this file renders ('' = all pages). */
  livePath: string;
  sections: Section[];
}

const s = (name: string, label: string, extra: Partial<Field> = {}): Field => ({ name, label, widget: 'string', ...extra });
const t = (name: string, label: string, extra: Partial<Field> = {}): Field => ({ name, label, widget: 'text', ...extra });
const list = (name: string, label: string, fields: Field[], extra: Partial<Field> = {}): Field =>
  ({ name, label, widget: 'list', fields, ...extra });
const obj = (name: string, label: string, fields: Field[], extra: Partial<Field> = {}): Field =>
  ({ name, label, widget: 'object', fields, ...extra });

const HREF_HINT = 'Sección de esta página (#contacto), ruta (/) o dirección https://';
const IMG_HINT = 'Ruta de una imagen del sitio, por ejemplo /assets/hero.jpg. Para usar una foto nueva hay que subirla primero a la carpeta assets/ del repositorio.';
const HIGHLIGHT_HINT = 'Se muestra en celeste al final del título.';
const LINES_HINT = 'Cada salto de línea se respeta en la página.';

const sel = (name: string, label: string, options: [string, string][], extra: Partial<Field> = {}): Field =>
  ({ name, label, widget: 'select', options: options.map(([value, label]) => ({ value, label })), ...extra });

// Same lists as build.mjs (WHY_ICONS, SPEC_ICONS, COLORS).
const COLORS: [string, string][] = [['sky', 'Celeste'], ['navy', 'Azul'], ['violet', 'Violeta'], ['green', 'Verde']];
const WHY_ICONS: [string, string][] = [
  ['heart', 'Corazón'], ['wallet', 'Billetera'], ['pin', 'Ubicación'], ['cal', 'Calendario'], ['team', 'Equipo'],
  ['home', 'Casa'], ['clock', 'Reloj'], ['car', 'Auto'], ['train', 'Tren'], ['user', 'Persona'], ['star', 'Estrella']
];
const SPEC_ICONS: [string, string][] = [
  ['fono', 'Fonoaudiología (globos de diálogo)'], ['to', 'Terapia ocupacional (mano)'], ['psi', 'Psicología (cabeza)'],
  ['psp', 'Psicopedagogía (libro)'], ['nut', 'Nutrición (manzana)'], ['ados', 'Evaluación (portapapeles)']
];

const titled = (heading: string, highlight: string, multiline = false): Field[] => [
  multiline ? t(heading, 'Título', { hint: LINES_HINT }) : s(heading, 'Título'),
  s(highlight, 'Título (parte destacada)', { hint: HIGHLIGHT_HINT })
];

export const PAGES: Page[] = [
  {
    id: 'site', label: 'General (contacto, menú y pie)', path: 'content/site.json', livePath: '/',
    sections: [
      {
        id: 'brand', label: 'Marca', description: 'Datos que se usan en toda la página.',
        fields: [
          s('brand', 'Nombre del centro'),
          s('domain', 'Dominio (con https)', { advanced: true, hint: 'Ej.: https://www.ecusaludintegral.cl, sin / al final.' }),
          { name: 'themeColor', label: 'Color del tema (navegador móvil)', widget: 'color', advanced: true },
          s('skipLink', 'Texto "ir al contenido"', { advanced: true, hint: 'Lo leen los lectores de pantalla.' })
        ]
      },
      {
        id: 'whatsapp', key: 'whatsapp', label: 'WhatsApp',
        description: 'El número al que llevan todos los botones "Agenda tu hora".',
        fields: [
          s('number', 'Número (solo dígitos)', { hint: 'Con código de país, sin + ni espacios. Ej.: 56956433313', pattern: ['^\\d{8,15}$', 'Solo dígitos, con código de país (ej.: 56912345678)'] }),
          s('display', 'Número como se muestra', { hint: 'Ej.: +56 9 5643 3313' }),
          t('bookingMessage', 'Mensaje inicial al agendar', { hint: 'El texto que aparece escrito en WhatsApp al tocar "Agenda tu hora".' }),
          s('floatLabel', 'Descripción del botón flotante', { advanced: true, hint: 'Lo leen los lectores de pantalla.' })
        ]
      },
      {
        id: 'nav', label: 'Menú principal', description: 'El menú de arriba y del pie de página.',
        fields: [
          list('nav', 'Enlaces del menú', [s('label', 'Texto'), s('href', 'Enlace', { hint: HREF_HINT })], { min: 1, summary: 'label' }),
          s('navCta', 'Botón del menú')
        ]
      },
      {
        id: 'footer', key: 'footer', label: 'Pie de página',
        fields: [s('legal', 'Texto legal', { hint: '{year} se reemplaza por el año actual.' })]
      }
    ]
  },
  {
    id: 'index', label: 'Página de inicio', path: 'content/index.json', livePath: '/',
    sections: [
      {
        id: 'hero', key: 'hero', label: 'Portada', anchor: 'inicio',
        description: 'Lo primero que ve quien entra a la página.',
        fields: [
          s('eyebrow', 'Texto sobre el título'),
          ...titled('title', 'titleHighlight'),
          t('lead', 'Bajada'),
          s('ctaPrimary', 'Botón principal (abre WhatsApp)'),
          s('ctaSecondary', 'Botón secundario'),
          s('ctaSecondaryHref', 'Enlace botón secundario', { hint: HREF_HINT }),
          list('facts', 'Datos destacados', [s('value', 'Dato (en negrita)'), s('text', 'Texto')], { min: 1, summary: 'value' }),
          obj('image', 'Imagen', [s('src', 'Archivo', { advanced: true, hint: IMG_HINT }), s('alt', 'Descripción de la imagen')])
        ]
      },
      {
        id: 'about', key: 'about', label: 'Quiénes somos',
        fields: [...titled('title', 'titleHighlight', true), t('lead', 'Texto')]
      },
      {
        id: 'why', key: 'why', label: '¿Por qué elegir ECU?',
        fields: [
          s('heading', 'Título'), t('intro', 'Introducción'),
          list('items', 'Razones', [sel('icon', 'Ícono', WHY_ICONS), s('title', 'Título'), t('text', 'Texto')], { min: 1, summary: 'title' })
        ]
      },
      {
        id: 'specialties', key: 'specialties', label: 'Especialidades', anchor: 'especialidades',
        fields: [
          s('heading', 'Título'), t('intro', 'Introducción'),
          list('items', 'Especialidades', [s('name', 'Nombre'), sel('icon', 'Ícono', SPEC_ICONS), sel('color', 'Color', COLORS)], { min: 1, summary: 'name' })
        ]
      },
      {
        id: 'spaces', key: 'spaces', label: 'Espacios', anchor: 'espacios',
        fields: [
          ...titled('heading', 'headingHighlight'), t('intro', 'Introducción'),
          list('photos', 'Fotos (la primera va grande)', [
            s('caption', 'Leyenda'), s('alt', 'Descripción de la foto'), s('src', 'Archivo', { advanced: true, hint: IMG_HINT })
          ], { min: 1, summary: 'caption' })
        ]
      },
      {
        id: 'story', key: 'story', label: 'Nuestra historia', anchor: 'nosotros',
        fields: [
          s('eyebrow', 'Texto sobre el título'),
          ...titled('heading', 'headingHighlight'),
          t('intro', 'Primer párrafo'),
          s('bodyBold', 'Segundo párrafo (inicio en negrita)'),
          t('body', 'Segundo párrafo (resto)'),
          s('signatureName', 'Firma: nombre'),
          s('signatureRole', 'Firma: cargo'),
          obj('photo', 'Foto', [s('src', 'Archivo', { advanced: true, hint: IMG_HINT }), s('alt', 'Descripción de la foto')])
        ]
      },
      {
        id: 'team', key: 'team', label: 'Equipo',
        fields: [
          ...titled('heading', 'headingHighlight'), t('intro', 'Introducción'),
          list('members', 'Profesionales', [
            s('name', 'Nombre'), s('role', 'Profesión'), s('photo', 'Foto', { hint: IMG_HINT })
          ], { min: 1, summary: 'name' })
        ]
      },
      {
        id: 'reviews', key: 'reviews', label: 'Reseñas',
        fields: [
          ...titled('heading', 'headingHighlight'), t('intro', 'Introducción'),
          s('scoreLabel', 'Texto sobre la nota'), s('score', 'Nota', { hint: 'Ej.: 4,8' }), s('count', 'Cantidad de reseñas', { hint: 'Ej.: 19 reseñas' }),
          list('items', 'Reseñas', [s('name', 'Nombre'), t('text', 'Reseña'), sel('color', 'Color de la inicial', COLORS)], { min: 1, summary: 'name' }),
          s('linkText', 'Texto del botón'), s('linkHref', 'Enlace del botón', { hint: HREF_HINT })
        ]
      },
      {
        id: 'contact', key: 'contact', label: 'Contacto y ubicación', anchor: 'contacto',
        fields: [
          ...titled('heading', 'headingHighlight'), t('intro', 'Introducción'),
          s('locationTitle', 'Ubicación: título'), s('address', 'Dirección'), s('addressNote', 'Ubicación: nota'),
          s('mapQuery', 'Dirección para el mapa', { hint: 'La que se busca en Google Maps para el mapa y el botón "Cómo llegar".' }),
          s('hoursTitle', 'Horario: título'), t('hours', 'Horario', { hint: LINES_HINT }),
          s('whatsappTitle', 'WhatsApp: título'), s('whatsappNote', 'WhatsApp: nota'),
          s('instagramTitle', 'Instagram: título'), s('instagramHandle', 'Instagram: usuario'),
          s('instagramHref', 'Instagram: enlace', { hint: HREF_HINT }), s('instagramNote', 'Instagram: nota'),
          s('parkingTitle', 'Estacionamiento: título'), s('parkingText', 'Estacionamiento: texto'),
          s('mapLinkText', 'Texto del botón del mapa')
        ]
      },
      {
        id: 'cta', key: 'cta', label: 'Llamado final',
        fields: [
          s('heading', 'Título'), t('text', 'Texto'), s('button', 'Botón (abre WhatsApp)'),
          t('whatsappMessage', 'Mensaje inicial en WhatsApp')
        ]
      },
      {
        id: 'meta', key: 'meta', label: 'SEO (Google y redes)',
        description: 'Cómo se ve la página en Google y al compartirla.',
        fields: [
          s('title', 'Título de la pestaña', { hint: 'Lo que aparece en Google y en la pestaña del navegador.' }),
          t('description', 'Meta descripción', { hint: 'El texto bajo el título en Google. Idealmente menos de 160 caracteres.' }),
          s('ogTitle', 'Título al compartir', { hint: 'Al compartir el enlace por WhatsApp, Facebook, etc.' }),
          t('ogDescription', 'Descripción al compartir'),
          s('ogImageAlt', 'Texto alternativo de la imagen al compartir'),
          s('canonical', 'URL canónica', { advanced: true })
        ]
      }
    ]
  }
];

/** Empty value for a new list item, shaped by its schema. */
export function emptyValue(field: Field): unknown {
  if (field.widget === 'object') return Object.fromEntries((field.fields ?? []).map(f => [f.name, emptyValue(f)]));
  if (field.widget === 'list') return [];
  if (field.widget === 'color') return '#00357B';
  if (field.widget === 'select') return field.options?.[0]?.value ?? '';
  return '';
}

/** New list item: an object built from `fields`, or '' for a list of texts. */
export function emptyItem(field: Field): unknown {
  return field.fields ? emptyValue({ name: '', label: '', widget: 'object', fields: field.fields }) : '';
}

/** Title of a list item: its summary field, else its first non-empty text. */
export function itemTitle(field: Field, item: unknown, index: number): string {
  if (item && typeof item === 'object') {
    const rec = item as Record<string, unknown>;
    const preferred = field.summary ? rec[field.summary] : undefined;
    if (typeof preferred === 'string' && preferred.trim()) return preferred;
    for (const f of field.fields ?? []) {
      const v = rec[f.name];
      if ((f.widget === 'string' || f.widget === 'text') && typeof v === 'string' && v.trim()) return v;
    }
  }
  if (typeof item === 'string' && item.trim()) return item;
  return `${field.itemLabel ?? 'Elemento'} ${index + 1}`;
}
