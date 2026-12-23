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
// The value props' icons, in the order of the items (map-pin, leaf, hand-heart, flame).
const VALUE_ICONS = ['map-pin', 'leaf', 'hand-heart', 'flame'];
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
    // A path on the shop only: "//other-site.com" or "/\other-site.com" would leave the shop.
    const link = (l) => (/^\/(?![/\\])[^\s"'<>\\]*$/.test(String(l || '')) ? String(l) : '/shop-all/');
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
      newsletter: { heading: text(value.heading, 80), text: text(value.text, 300) },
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
// Finds or creates the template, widget and placement for one slot on the store, and saves its settings.
// Everything is looked up by name each time (not remembered), so a widget deleted in BigCommerce is
// simply made again. found: the store's templates and widgets, shared by the slots of one save.
async function saveSlot(bc, env, slot, settings, found) {
  const { template, region } = SLOTS[slot];
  found.templates = found.templates || (await bc.get('/v3/content/widget-templates?limit=250')).data;
  found.widgets = found.widgets || (await bc.get('/v3/content/widgets?limit=250')).data;

  let tpl = found.templates.find((t) => t.name === NAME(slot));
  if (!tpl) {
    tpl = (await bc.post('/v3/content/widget-templates', { name: NAME(slot), template })).data;
    found.templates.push(tpl);
  } else if (tpl.template !== template) {
    await bc.put(`/v3/content/widget-templates/${tpl.uuid}`, { name: NAME(slot), template, create_new_version: false });
  }

  let widget = found.widgets.find((w) => w.name === NAME(slot));
  if (widget) {
    await bc.put(`/v3/content/widgets/${widget.uuid}`, { widget_configuration: settings });
  } else {
    widget = (await bc.post('/v3/content/widgets', { name: NAME(slot), widget_template_uuid: tpl.uuid, widget_configuration: settings, channel_id: Number(env.CHANNEL_ID) })).data;
    found.widgets.push(widget);
  }

  const placed = (await bc.get(`/v3/content/placements?widget_uuid=${widget.uuid}&limit=50`)).data;
  if (!placed.length) {
    await bc.post('/v3/content/placements', { widget_uuid: widget.uuid, template_file: 'pages/home', region, status: 'active', sort_order: 1, channel_id: Number(env.CHANNEL_ID) });
  } else if (!placed.some((pl) => pl.status === 'active')) {
    await bc.put(`/v3/content/placements/${placed[0].uuid}`, { status: 'active' });
  }
}

async function savePage(bc, type, change) {
  const page = (await bc.get('/v3/content/pages?limit=250')).data.find((p) => p.type === type && (type !== 'page' || p.url === '/shipping-returns/'));
  if (!page) throw new AdminError('That page could not be found in BigCommerce.');
  await bc.put(`/v3/content/pages/${page.id}`, change);
}

// The widget each saved section needs on the store. A section whose widget isn't on the store (for
// example deleted in BigCommerce) counts as not saved, so the admin shows what shoppers actually see.
const KEY_SLOT = { announcement: 'announcement', home: 'showcase', footer: 'newsletter', promos: 'promos', notePhotos: 'notePhotos' };

// Saved editor copies, keyed like the React site's site_content rows. With bc, checked against the store.
export async function getContent(env, bc) {
  const keys = ['announcement', 'home', 'shipping', 'contact', 'blog', 'footer', 'featured', 'notePhotos', 'promos'];
  const values = await Promise.all(keys.map((k) => env.STORE.get(`content:${k}`, 'json')));
  const saved = Object.fromEntries(keys.map((k, i) => [k, values[i]]).filter(([, v]) => v));
  if (!bc) return saved;

  const [widgets, placements] = await Promise.all([
    bc.get('/v3/content/widgets?limit=250').then((r) => r.data),
    bc.get('/v3/content/placements?limit=250').then((r) => r.data),
  ]);
  const live = new Set(placements.filter((pl) => pl.status === 'active').map((pl) => pl.widget?.uuid));
  const onStore = (slot) => widgets.find((w) => w.name === NAME(slot) && live.has(w.uuid));
  for (const [key, slot] of Object.entries(KEY_SLOT)) if (saved[key] && !onStore(slot)) delete saved[key];
  // The featured candles are whatever the store's products widget lists.
  const products = onStore('products');
  const ids = String(products?.widget_configuration?.ids || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length) saved.featured = { ids }; else delete saved.featured;
  return saved;
}

export async function saveContent(bc, env, origin, pages) {
  const saved = await getContent(env, bc);
  const found = {};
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
      await saveSlot(bc, env, 'products', widgetSettings('home', home, origin, featuredIds).products, found);
    } else if (['announcement', 'home', 'footer', 'notePhotos', 'promos'].includes(key)) {
      const settings = widgetSettings(key, value, origin, featuredIds);
      for (const [slot, s] of Object.entries(settings)) await saveSlot(bc, env, slot, s, found);
    } else {
      throw new AdminError('Unknown content section.');
    }
    await env.STORE.put(`content:${key}`, JSON.stringify(value));
  }
  return { ok: true };
}
