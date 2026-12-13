// The Content tab (CMS). Each homepage and footer section is a BigCommerce widget placed in a content
// slot that only the Pink Tomato theme has, so the live Capacity theme is never affected. A widget
// uses the React site's markup, so a saved section looks exactly like the theme's built-in one.
// Shipping & Returns and Contact Us are BigCommerce pages, saved through the Pages API.
// The editor's own copy of each section is kept in KV so the Content tab can reload it.
import { AdminError } from './bigcommerce.js';

const svg = (name, size) => `<svg class="pt-i" width="${size}" height="${size}" aria-hidden="true"><use href="#pt-${name}"></use></svg>`;
// Widgets that save "hidden" still render this, so the slot knows to hide its built-in version.
const HIDDEN = '<span class="pt-widget-hidden" hidden></span>';

// Each slot: its region in the theme and the Handlebars template BigCommerce renders.
export const SLOTS = {
  announcement: {
    region: 'pt_announcement--global',
    template: `{{#if show}}<div class="announcement-bar"><p class="sr-only">{{summary}}</p><div class="marquee-viewport" aria-hidden="true"><div class="marquee">{{#each tracks}}<div class="marquee-track">{{#each items}}<span class="marquee-item"><span class="marquee-chip"><svg class="pt-i" width="14" height="14" aria-hidden="true"><use href="#pt-{{icon}}"></use></svg></span>{{text}}<span class="marquee-sep">${svg('flame', 12)}</span></span>{{/each}}</div>{{/each}}</div></div></div>{{else}}${HIDDEN}{{/if}}`,
  },
  // The homepage hero (templates/components/pinktomato/home-showcase.html) reads this marker.
  showcase: {
    region: 'pt_home_showcase',
    template: '<span data-pt-showcase-copy data-eyebrow="{{eyebrow}}" data-tagline="{{tagline}}" data-text="{{text}}" data-button="{{button}}" data-slides="{{slides}}" hidden></span>',
  },
  values: {
    region: 'pt_home_values',
    template: `{{#if show}}<section class="value-props container" aria-label="What makes our products special" data-pt-light><ul class="value-props-list">{{#each items}}<li class="reveal value-prop" data-pt-reveal="{{delay}}"><span class="value-prop-icon"><svg class="pt-i" width="24" height="24" aria-hidden="true"><use href="#pt-{{icon}}"></use></svg></span><div><h3>{{title}}</h3><p>{{text}}</p></div></li>{{/each}}</ul></section>{{else}}${HIDDEN}{{/if}}`,
  },
  products: {
    region: 'pt_home_products',
    // The heading's last word is in italics, like the theme's "Our most-loved <em>scents</em>".
    // No marker without picks, so the homepage keeps its signature candles.
    template: `<div class="reveal section-head" data-pt-reveal="0"><div><p class="eyebrow">{{eyebrow}}</p><h2 class="section-title">{{titleStart}} <em>{{titleEnd}}</em></h2></div><a href="/candles/" class="text-link">Shop all candles ${svg('arrow-right', 16)}</a></div>{{#if ids}}<span data-pt-featured="{{ids}}" hidden></span>{{/if}}`,
  },
  // Scent-note photos (Content → Products → Scent notes), by note name, for every page (templates/components/common/footer.html).
  // Promotions (Content > Promotions), for the homepage section and the product-page strip.
  promos: {
    region: 'pt_promos--global',
    template: '<span data-pt-promos="{{data}}" hidden></span>',
  },
  notePhotos: {
    region: 'pt_note_photos--global',
    template: '<span data-pt-note-photos="{{photos}}" hidden></span>',
  },
  newsletter: {
    region: 'pt_footer_newsletter--global',
    template: '<h2 class="footer-heading">{{heading}}</h2><p class="footer-sub">{{text}}</p>',
  },
  address: {
    region: 'pt_footer_address--global',
    template: '<address>{{address}}</address>',
  },
  copyright: {
    region: 'pt_footer_copyright--global',
    template: '<span>&copy; <span data-pt-year></span> {{name}}</span>',
  },
};

// The same icons, in the same order, as the theme's built-in announcement bar and quality facts.
const ANNOUNCEMENT_ICONS = ['map-pin', 'leaf', 'flame', 'heart'];
const VALUE_ICONS = ['leaf', 'flame', 'map-pin', 'hand-heart'];
// The hero's candles: product, its cut-out photo, scent notes and ingredient pictures, as JSON for the theme.
function heroSlides(slides, origin) {
  // Seven, like the theme's showcase.
  const list = (Array.isArray(slides) ? slides : []).filter((s) => Number.isInteger(Number(s.id)) && Number(s.id) > 0).slice(0, 7).map((s) => ({
    id: Number(s.id),
    cutout: s.cutout ? imageUrl(s.cutout, origin) : '',
    notes: (s.notes || []).map((n) => text(n, 40)).filter(Boolean).slice(0, 8),
    color: /^#[0-9a-f]{6}$/i.test(String(s.color || '')) ? String(s.color).toLowerCase() : '',
    images: (s.images || []).slice(0, 4).map((src) => imageUrl(src, origin)),
  }));
  return JSON.stringify(list);
}

// Photos left at the React site's built-in paths are served by this Worker from its own files.
const imageUrl = (src, origin) => {
  const value = String(src || '').trim();
  if (value.startsWith('/images/')) return origin + value;
  if (/^https:\/\/[^\s"'()<>]+$/.test(value) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[^\s"'()<>]*$/.test(value)) return value;
  throw new AdminError('One of the photos has an address that can\'t be used. Please upload it again.');
};

const text = (value, max = 400) => String(value ?? '').trim().slice(0, max);
// "Our most-loved scents" -> "Our most-loved" + "scents" (shown in italics).
const splitTitle = (title) => { const words = title.split(/\s+/).filter(Boolean); return { titleStart: words.slice(0, -1).join(' '), titleEnd: words[words.length - 1] || '' }; };

// The editor's sections, turned into each widget's settings.
export function widgetSettings(key, value, origin, featuredIds) {
  if (key === 'announcement') {
    const items = (value.items || []).filter((m) => m.visible !== false && text(m.text)).slice(0, 6)
      .map((m, i) => ({ text: text(m.text, 120), icon: ANNOUNCEMENT_ICONS[i % ANNOUNCEMENT_ICONS.length] }));
    const row = [...items, ...items];
    return { announcement: { show: items.length > 0, summary: items.map((m) => m.text).join('. '), tracks: [{ items: [...row, ...row] }, { items: [...row, ...row] }] } };
  }
  if (key === 'home') {
    const v = value;
    return {
      showcase: { eyebrow: text(v.heroEyebrow, 60), tagline: text(v.heroTitle, 80), text: text(v.heroText, 220), button: text(v.heroButton, 40), slides: heroSlides(v.heroSlides, origin) },
      values: { show: v.showValueProps !== false, items: (v.valueProps || []).slice(0, 4).map((c, i) => ({ title: text(c.title, 80), text: text(c.text, 200), icon: VALUE_ICONS[i % 4], delay: i * 90 })) },
      products: { eyebrow: text(v.productsEyebrow, 80), ...splitTitle(text(v.productsTitle, 120)), ids: featuredIds },
    };
  }
  if (key === 'promos') {
    const v = value || {};
    const link = (l) => (/^\/[^\s"'<>]*$/.test(String(l || '')) ? String(l) : '/shop-all/');
    const img = (src) => (src ? imageUrl(src, origin) : '');
    const data = {
      show: v.show !== false,
      showOnProducts: v.showOnProducts !== false,
      eyebrow: text(v.eyebrow, 60),
      title: text(v.title, 120),
      items: (v.items || []).slice(0, 4).map((it) => ({
        on: Boolean(it.on), badge: text(it.badge, 30), title: text(it.title, 80), text: text(it.text, 260),
        code: text(it.code, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, ''), image: img(it.image),
        button: text(it.button, 40), link: link(it.link),
      })),
      bundle: v.bundle ? {
        on: Boolean(v.bundle.on), title: text(v.bundle.title, 80), text: text(v.bundle.text, 400),
        tiers: (v.bundle.tiers || []).slice(0, 8).map((t) => ({ qty: text(t.qty, 40), off: text(t.off, 60) })),
        note: text(v.bundle.note, 300), image: img(v.bundle.image),
      } : null,
    };
    return { promos: { data: JSON.stringify(data) } };
  }
  if (key === 'notePhotos') {
    const photos = {};
    for (const [note, src] of Object.entries(value.photos || {}).slice(0, 80)) {
      const name = text(note, 40).toLowerCase().replace(/\s+/g, ' ');
      if (name && src) photos[name] = imageUrl(src, origin);
    }
    return { notePhotos: { photos: JSON.stringify(photos) } };
  }
  if (key === 'footer') {
    return {
      newsletter: { heading: text(value.heading, 80), text: text(value.text, 200) },
      address: { address: text(value.address, 200) },
      copyright: { name: text(value.copyright, 80) },
    };
  }
  return {};
}

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Shipping & Returns: the words "Contact Us" link to the contact page, as on the React site.
export function shippingHtml(sections) {
  return (sections || []).map((s) => {
    const paragraphs = String(s.body || '').split(/\n\s*\n/).filter((p) => p.trim())
      .map((p) => `<p>${escapeHtml(p.trim()).split('Contact Us').join('<a href="/contact-us/">Contact Us</a>')}</p>`).join('\n');
    return `<p><strong>${escapeHtml(text(s.heading, 120))}</strong></p>\n${paragraphs}`;
  }).join('\n');
}

const NAME = (slot) => `Pink Tomato · ${slot}`;
const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };

// Finds or creates the template, widget and placement for one slot, and saves its settings.
async function saveSlot(bc, env, slot, settings) {
  const { template, region } = SLOTS[slot];
  const ref = JSON.parse((await env.STORE.get(`cms:${slot}`)) || '{}');

  if (!ref.template) {
    const existing = (await bc.get('/v3/content/widget-templates?limit=250')).data.find((t) => t.name === NAME(slot));
    ref.template = existing?.uuid || (await bc.post('/v3/content/widget-templates', { name: NAME(slot), template })).data.uuid;
    ref.templateHash = existing ? '' : hash(template);
  }
  if (ref.templateHash !== hash(template)) {
    await bc.put(`/v3/content/widget-templates/${ref.template}`, { name: NAME(slot), template, create_new_version: false });
    ref.templateHash = hash(template);
  }

  if (!ref.widget) {
    const existing = (await bc.get('/v3/content/widgets?limit=250')).data.find((w) => w.name === NAME(slot));
    ref.widget = existing?.uuid;
  }
  if (ref.widget) {
    await bc.put(`/v3/content/widgets/${ref.widget}`, { widget_configuration: settings });
  } else {
    ref.widget = (await bc.post('/v3/content/widgets', { name: NAME(slot), widget_template_uuid: ref.template, widget_configuration: settings, channel_id: Number(env.CHANNEL_ID) })).data.uuid;
  }

  if (!ref.placement) {
    const placed = (await bc.get(`/v3/content/placements?widget_uuid=${ref.widget}&limit=50`)).data;
    ref.placement = placed[0]?.uuid || (await bc.post('/v3/content/placements', {
      widget_uuid: ref.widget, template_file: 'pages/home', region, status: 'active', sort_order: 1, channel_id: Number(env.CHANNEL_ID),
    })).data.uuid;
  }
  await env.STORE.put(`cms:${slot}`, JSON.stringify(ref));
}

async function savePage(bc, type, change) {
  const page = (await bc.get('/v3/content/pages?limit=250')).data.find((p) => p.type === type && (type !== 'page' || p.url === '/shipping-returns/'));
  if (!page) throw new AdminError('That page could not be found in BigCommerce.');
  await bc.put(`/v3/content/pages/${page.id}`, change);
}

// Saved editor copies, keyed like the React site's site_content rows.
export async function getContent(env) {
  const keys = ['announcement', 'home', 'shipping', 'contact', 'blog', 'footer', 'featured', 'notePhotos', 'promos'];
  const values = await Promise.all(keys.map((k) => env.STORE.get(`content:${k}`, 'json')));
  return Object.fromEntries(keys.map((k, i) => [k, values[i]]).filter(([, v]) => v));
}

export async function saveContent(bc, env, origin, pages) {
  const saved = await getContent(env);
  const next = { ...saved };
  for (const { key, value } of pages) next[key] = value;
  const featuredIds = (next.featured?.ids || []).filter((n) => Number.isInteger(n) && n > 0).slice(0, 8).join(',');

  for (const { key, value } of pages) {
    if (key === 'shipping') {
      await savePage(bc, 'page', { name: text(value.title, 100) || 'Shipping & Returns', body: shippingHtml(value.sections) });
    } else if (key === 'contact') {
      await savePage(bc, 'contact_form', { name: text(value.title, 100) || 'Contact Us', body: `<p>${escapeHtml(text(value.intro, 1000))}</p>` });
    } else if (key === 'blog') {
      await savePage(bc, 'blog', { name: text(value.title, 100) || 'Blog' });
    } else if (key === 'featured') {
      // The featured list lives in the homepage's products slot, so that slot is saved again.
      const home = next.home || { productsEyebrow: 'Featured candles', productsTitle: 'Our most-loved scents' };
      await saveSlot(bc, env, 'products', widgetSettings('home', home, origin, featuredIds).products);
    } else if (['announcement', 'home', 'footer', 'notePhotos', 'promos'].includes(key)) {
      const settings = widgetSettings(key, value, origin, featuredIds);
      for (const [slot, s] of Object.entries(settings)) await saveSlot(bc, env, slot, s);
    } else {
      throw new AdminError('Unknown content section.');
    }
    await env.STORE.put(`content:${key}`, JSON.stringify(value));
  }
  return { ok: true };
}
