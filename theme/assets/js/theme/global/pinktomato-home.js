// Scroll reveals, featured candles, fragrance profiles, product lines and reviews on the homepage.
import { artFor } from './pinktomato-notes';

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const money = (n) => `$${Number(n).toFixed(2)}`;

function plainText(html) {
    const box = document.createElement('textarea');
    box.innerHTML = (html || '').replace(/<br[^>]*>/g, '\n').replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '');
    return box.value;
}

const field = (text, label) => {
    const match = text.match(new RegExp(`${label}:\\s*([^\\n]+)`));
    return match ? match[1].trim().replace(/\.$/, '') : null;
};

function scentProfile(html) {
    const text = plainText(html);
    const mood = field(text, 'Mood');
    const notes = field(text, 'Scent Notes');
    if (!mood || !notes) return null;
    return {
        moods: mood.split(',').map((s) => s.trim()).filter(Boolean),
        notes: notes.replace(/\band\b/g, ',').split(',').map((s) => s.trim()).filter(Boolean),
        burnTime: field(text, 'Burn Time'),
        intro: text.split('\n').map((s) => s.trim()).find((s) => s.length > 60) || '',
    };
}

const icon = (name, size) => `<svg class="pt-i" width="${size}" height="${size}" aria-hidden="true"><use href="#pt-${name}"></use></svg>`;

function initReveals() {
    const items = document.querySelectorAll('[data-pt-reveal]');
    const show = (el) => {
        el.style.transitionDelay = `${el.dataset.ptReveal || 0}ms`;
        el.classList.add('is-visible');
    };
    if (!('IntersectionObserver' in window)) {
        items.forEach(show);
        return;
    }
    // Cards inside a sideways swipe row (phones) all appear once, together, when the row comes into
    // view, and then stay put: revealing them one by one as they're swiped in made the row wobble.
    const swipes = (el) => el.parentElement && /auto|scroll/.test(getComputedStyle(el.parentElement).overflowX);
    const rows = new Set();
    const inRows = Array.from(items).filter((el) => swipes(el) && rows.add(el.parentElement));
    if (rows.size) {
        const rowObserver = new IntersectionObserver((entries) => {
            entries.forEach((e) => {
                if (!e.isIntersecting) return;
                Array.from(e.target.children).forEach((el, i) => { if (el.matches('[data-pt-reveal]')) { el.dataset.ptReveal = String(i * 60); show(el); } });
                rowObserver.unobserve(e.target);
            });
        }, { rootMargin: '0px 0px -8% 0px' });
        rows.forEach((row) => rowObserver.observe(row));
    }
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            // The four fact cards under the hero come and go on wider screens: they appear as you
            // scroll down from the header and slide away again when you scroll back up to it.
            const repeat = e.target.closest('.value-props');
            if (e.isIntersecting) {
                show(e.target);
                if (!repeat) observer.unobserve(e.target);
            } else if (repeat && e.boundingClientRect.top > 0) {
                e.target.classList.remove('is-visible');
            }
        });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach((el) => { if (!inRows.includes(el)) observer.observe(el); });

    const steps = document.querySelector('[data-pt-process]');
    if (steps) {
        const stepObserver = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            steps.classList.add('is-in');
            stepObserver.disconnect();
        }, { rootMargin: '0px 0px -20% 0px' });
        stepObserver.observe(steps);
    }
}

const QUERY = `query MoodProducts {
  site { products(first: 50) { edges { node {
    entityId name path description
    defaultImage { url(width: 800) altText }
    prices { price { value } priceRange { min { value } max { value } } }
  } } } }
}`;

async function loadProducts(token) {
    const response = await fetch('/graphql', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: QUERY }),
    });
    if (!response.ok) throw new Error(`Mood products failed: ${response.status}`);
    const { data } = await response.json();
    return data.site.products.edges.map((e) => e.node).sort((a, b) => b.entityId - a.entityId);
}

async function initMoodFinder(token) {
    const section = document.querySelector('[data-pt-mood]');
    if (!section || !token) return;

    let products;
    try {
        products = await loadProducts(token);
    } catch (err) {
        return;
    }

    const used = new Set();
    const items = products
        .map((product) => ({ product, profile: scentProfile(product.description) }))
        .filter((x) => x.profile)
        .map((x) => {
            const mood = x.profile.moods.find((m) => !used.has(m)) || x.profile.moods[0];
            used.add(mood);
            return { ...x, mood };
        });
    if (!items.length) return;

    const chips = section.querySelector('[data-pt-mood-chips]');
    const stage = section.querySelector('[data-pt-mood-stage]');
    let active = 0;
    let touched = false;

    const price = ({ prices }) => {
        const { min, max } = prices.priceRange;
        return min.value === max.value ? money(prices.price.value) : `${money(min.value)} - ${money(max.value)}`;
    };

    const render = () => {
        const { product, profile } = items[active];
        const href = escapeHtml(product.path);
        const name = escapeHtml(product.name);
        Array.from(chips.children).forEach((chip, i) => {
            chip.classList.toggle('is-active', i === active);
            chip.setAttribute('aria-selected', String(i === active));
        });
        stage.innerHTML = `
            <a href="${href}" class="mood-image">
                <img src="${escapeHtml(product.defaultImage ? product.defaultImage.url : '')}" alt="${name}">
                <span class="mood-image-glow" aria-hidden="true"></span>
            </a>
            <div class="mood-copy">
                <div class="mood-tags">${profile.moods.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</div>
                <h3 class="mood-name">${name}</h3>
                <p class="mood-intro">${escapeHtml(profile.intro)}</p>
                <p class="mood-label">Scent notes</p>
                <ul class="mood-notes">${profile.notes.map((n, i) => `<li style="--d: ${i * 45}ms">${escapeHtml(n)}</li>`).join('')}</ul>
                <div class="mood-foot">
                    <span class="mood-price">${price(product)}</span>
                    ${profile.burnTime ? `<span class="mood-burn">${icon('flame', 15)} ${escapeHtml(profile.burnTime)}</span>` : ''}
                </div>
                <a href="${href}" class="button button-primary">Shop ${name} ${icon('arrow-right', 16)}</a>
            </div>`;
    };

    chips.innerHTML = items.map((it, i) => `<button type="button" role="tab" class="mood-chip" data-index="${i}">${escapeHtml(it.mood)}</button>`).join('');
    chips.addEventListener('click', (event) => {
        const chip = event.target.closest('.mood-chip');
        if (!chip) return;
        active = Number(chip.dataset.index);
        touched = true;
        render();
    });
    section.hidden = false;
    render();

    // Gently cycle through moods until the visitor picks one.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || items.length < 2 || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const timer = setInterval(() => {
            if (touched) {
                clearInterval(timer);
                return;
            }
            active = (active + 1) % items.length;
            render();
        }, 5000);
    }, { rootMargin: '0px 0px -10% 0px' });
    observer.observe(section);
}

const FEATURED_QUERY = `query Featured($ids: [Int!]) {
  site { products(entityIds: $ids, first: 50) { edges { node {
    entityId name path
    defaultImage { url(width: 640) }
    prices { price { value } priceRange { min { value } max { value } } }
  } } } }
}`;

// "COFFEE LATTE" → "Coffee Latte" (some product names are typed in capitals).
const niceName = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : s);

export const card = (p, i, { badge = true, note = '' } = {}) => {
    const name = escapeHtml(niceName(p.name));
    const href = escapeHtml(p.path);
    const { min, max } = p.prices.priceRange;
    const price = min.value === max.value ? money(p.prices.price.value) : `${money(min.value)} - ${money(max.value)}`;
    return `<article class="reveal product-item is-visible" style="transition-delay:${(i % 4) * 90}ms">
        <div class="product-item-thumbnail">
            <a href="${href}" class="product-item-image" tabindex="-1" aria-hidden="true"><img src="${escapeHtml(p.defaultImage ? p.defaultImage.url : '')}" alt="" loading="lazy"></a>
            ${badge ? '<span class="product-badge">New</span>' : ''}
            <form action="/wishlist.php?action=add&amp;product_id=${p.entityId}" method="post">
                <button type="submit" class="card-wishlist" aria-label="Add ${name} to wishlist">${icon('heart', 18)}</button>
            </form>
            <button type="button" class="quick-view-button quickview" data-product-id="${p.entityId}">${icon('eye', 16)} Quick View</button>
        </div>
        <div class="product-item-details">
            ${note ? `<p class="product-item-note">${escapeHtml(note)}</p>` : ''}
            <h3 class="product-item-title"><a href="${href}">${name}</a></h3>
            <div class="product-item-price">${price}</div>
            <a href="${href}" class="product-item-action">Choose options ${icon('arrow-right', 16)}</a>
        </div>
    </article>`;
};

// How each featured candle smells, in a few words (from Theresa's scent list).
const SCENT_FEEL = {
    113: 'Bright & uplifting', 115: 'Calm & classic', 120: 'Floral & refreshing', 121: 'Coastal & calm',
    126: 'Warm & smoky', 133: 'Sweet & creamy', 139: 'Rich & comforting', 116: 'Fresh & evergreen',
    129: 'Fresh & herbal', 138: 'Warm & spiced', 128: 'Soft & floral', 119: 'Cozy & nostalgic',
    118: 'Crisp & peaceful', 117: 'Smoky & bold', 125: 'Rich & honeyed', 127: 'Warm & refined',
    122: 'Clean & relaxing', 123: 'Dreamy & calm', 114: 'Fresh & serene', 130: 'Smooth & refined',
};

// The featured candles: the admin's saved list (data-pt-featured="12,7,3" from Content → Homepage),
// else the template's data-default-ids. The newest products the page rendered are only a fallback.
async function initFeatured(token) {
    const marker = document.querySelector('[data-pt-featured]');
    const grid = document.querySelector('[data-pt-product-grid]');
    if (!grid) return;
    const list = (s) => String(s || '').split(',').map(Number).filter(Boolean);
    const ids = marker ? list(marker.dataset.ptFeatured) : list(grid.dataset.defaultIds);
    const reveal = () => grid.classList.add('is-loaded');
    const fallback = setTimeout(reveal, 5000);
    if (!ids.length || !token) { clearTimeout(fallback); reveal(); return; }
    try {
        const response = await fetch('/graphql', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ query: FEATURED_QUERY, variables: { ids } }),
        });
        const { data } = await response.json();
        const byId = new Map(data.site.products.edges.map((e) => [e.node.entityId, e.node]));
        const chosen = ids.map((id) => byId.get(id)).filter(Boolean);
        if (chosen.length) {
            grid.innerHTML = chosen.map((p, i) => card(p, i, { badge: false, note: SCENT_FEEL[p.entityId] || '' })).join('');
            grid.classList.add('is-featured');
        }
    } catch (err) {
        // Keep the newest products if the list can't load.
    }
    clearTimeout(fallback);
    reveal();
}

// Shop by fragrance profile: each tile draws its ingredients.
function initProfiles() {
    document.querySelectorAll('[data-pt-profile-art]').forEach((el) => {
        const art = artFor(el.dataset.ptProfileArt.split(','));
        el.innerHTML = art.map((svg, i) => `<span class="profile-note" style="--n:${i}">${svg}</span>`).join('');
    });
}

// Beyond the flame: a product line with its own visible store category links there; reed diffusers and
// room sprays stay "Coming soon" (linking to the contact form) until that category exists.
function initProductLines() {
    const cats = document.querySelector('template[data-pt-categories]');
    if (!cats) return;
    const found = Array.from(cats.content.querySelectorAll('a'));
    document.querySelectorAll('[data-pt-line]').forEach((link) => {
        const hit = found.find((a) => a.textContent.toLowerCase().indexOf(link.dataset.ptLine) !== -1);
        if (!hit) return;
        link.href = hit.getAttribute('href');
        const card = link.closest('[data-pt-soon]');
        if (!card) return;
        card.removeAttribute('data-pt-soon');
        const label = card.querySelector('[data-pt-soon-label]');
        if (label) label.remove();
        link.firstChild.textContent = `Shop ${card.querySelector('h3').textContent.replace(/^Artisan /, '').toLowerCase()} `;
    });
}

// Shop by category appears once the store has at least two visible categories besides Shop All.
// Shop by category appears once the store has at least two visible categories besides Shop All.
// Tiles without their own photo (set in the admin, Content → Categories) show one of that category's
// product photos, as taken (background kept).
const CATEGORY_PRODUCT = { candles: 128, 'wax melts': 132, floral: 120, 'fresh & citrus': 113, 'warm & woody': 130, 'sweet & cozy': 133 };
const FALLBACK_PRODUCTS = [115, 133, 129, 121, 117, 118];

function initCategories(token) {
    const section = document.querySelector('[data-pt-home-categories]');
    if (!section) return;
    const tiles = Array.from(section.querySelectorAll('[data-pt-category-tile]'));
    if (tiles.length < 2) return;
    const wanted = [];
    tiles.forEach((tile, i) => {
        tile.dataset.ptReveal = String(i * 80);
        const link = tile.querySelector('.category-tile');
        if (!link || link.querySelector('.category-tile-img')) return;
        const id = CATEGORY_PRODUCT[(tile.dataset.name || '').trim().toLowerCase()] || FALLBACK_PRODUCTS[i % FALLBACK_PRODUCTS.length];
        wanted.push({ link, id });
    });
    section.hidden = false;
    if (!wanted.length || !token) return;
    fetch('/graphql', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: 'query Tiles($ids: [Int!]) { site { products(entityIds: $ids, first: 20) { edges { node { entityId defaultImage { url(width: 700) } } } } } }', variables: { ids: wanted.map((w) => w.id) } }),
    })
        .then((r) => r.json())
        .then(({ data }) => {
            const url = new Map(data.site.products.edges.map((e) => [e.node.entityId, e.node.defaultImage && e.node.defaultImage.url]));
            wanted.forEach(({ link, id }) => {
                if (!url.get(id)) return;
                const img = document.createElement('img');
                img.className = 'category-tile-img is-photo';
                img.alt = '';
                img.src = url.get(id);
                link.prepend(img);
            });
        })
        .catch(() => { /* the warm gradient stays */ });
}

const REVIEWS_QUERY = `query HomeReviews {
  site { products(first: 50) { edges { node {
    name path
    reviews(first: 5) { edges { node { title text rating author { name } } } }
  } } } }
}`;
const stars = (n) => Array.from({ length: 5 }, (_, i) => `<span class="${i < n ? 'is-on' : ''}">${icon('star', 16)}</span>`).join('');

// Kind words: only real, approved BigCommerce reviews (4 stars and up). No reviews, no section.
async function initReviews(token) {
    const section = document.querySelector('[data-pt-home-reviews]');
    const cards = section && section.querySelector('[data-pt-review-cards]');
    if (!cards || !token) return;
    try {
        const response = await fetch('/graphql', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ query: REVIEWS_QUERY }),
        });
        const { data } = await response.json();
        const reviews = data.site.products.edges.flatMap(({ node: p }) => p.reviews.edges.map(({ node: r }) => ({ ...r, product: p })))
            .filter((r) => r.rating >= 4 && (r.text || r.title))
            .slice(0, 6);
        if (!reviews.length) return;
        cards.innerHTML = reviews.map((r, i) => `<figure class="reveal review-card" data-pt-reveal="${i * 90}">
            <div class="review-stars" aria-label="${r.rating} out of 5 stars">${stars(r.rating)}</div>
            ${r.title ? `<h3>${escapeHtml(r.title)}</h3>` : ''}
            <blockquote><p>${escapeHtml(r.text || "")}</p></blockquote>
            <figcaption><strong>${escapeHtml(r.author && r.author.name ? r.author.name : 'A happy customer')}</strong>
                <a href="${escapeHtml(r.product.path)}">${escapeHtml(r.product.name)}</a></figcaption>
        </figure>`).join('');
        section.hidden = false;
        // The new cards fade in like the rest of the page.
        const observer = new IntersectionObserver((entries) => entries.filter((e) => e.isIntersecting).forEach((e) => {
            e.target.style.transitionDelay = `${e.target.dataset.ptReveal || 0}ms`;
            e.target.classList.add('is-visible');
            observer.unobserve(e.target);
        }), { rootMargin: '0px 0px -8% 0px' });
        Array.from(section.querySelectorAll('[data-pt-reveal]')).forEach((el) => observer.observe(el));
    } catch (err) {
        // No reviews section if they can't load.
    }
}

export default function pinkTomatoHome(context) {
    initCategories(context.storefrontApiToken);
    initProfiles();
    initProductLines();
    initReveals();
    initReviews(context.storefrontApiToken);
    // A saved "hide the mood finder" choice arrives as a marker in its content slot.
    if (!document.querySelector('[data-pt-hide-mood]')) initMoodFinder(context.storefrontApiToken);
    initFeatured(context.storefrontApiToken);
}
