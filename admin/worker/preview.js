// The Content tab's preview: the real store homepage, fetched live, with the admin's unsaved edits put
// into the same content slots a saved widget would fill. The preview therefore always matches the store,
// whatever the theme looks like. The admin shows it in a sandboxed frame (no access to the admin's
// session); the store's product lookups go through /preview-graphql below.
import { SLOTS, escapeHtml, shippingHtml, widgetSettings } from './content.js';

export const STORE_ORIGIN = 'https://pinktomatoco.com';

// Just enough of Handlebars for the widget templates in content.js: {{x}}, {{a.b}}, {{this}},
// {{#if x}}…{{else}}…{{/if}} and {{#each x}}…{{/each}}. Values are HTML-escaped, like Handlebars.
const escape = (v) => String(v ?? '').replace(/[&<>"'`=]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;', '`': '&#x60;', '=': '&#x3D;' }[c]));

function parse(tokens, pos, stops) {
  const nodes = [];
  while (pos.i < tokens.length) {
    const t = tokens[pos.i];
    const m = t.match(/^\{\{\s*([#/]?)(\w+)?\s*([^}]*?)\s*\}\}$/);
    if (!m) { nodes.push({ text: t }); pos.i += 1; continue; }
    const [, sigil, word, rest] = m;
    if (stops.includes(sigil + word)) return nodes;
    pos.i += 1;
    if (sigil === '#' && (word === 'if' || word === 'each')) {
      const body = parse(tokens, pos, word === 'if' ? ['else', '/if'] : ['/each']);
      let other = [];
      if (tokens[pos.i] && /^\{\{\s*else\s*\}\}$/.test(tokens[pos.i])) { pos.i += 1; other = parse(tokens, pos, ['/if']); }
      pos.i += 1; // the closing tag
      nodes.push({ block: word, path: rest.trim(), body, other });
    } else {
      nodes.push({ path: t.slice(2, -2).trim() });
    }
  }
  return nodes;
}

const lookup = (ctx, path) => (path === 'this' ? ctx : path.split('.').reduce((v, k) => (v == null ? v : v[k]), ctx));
const truthy = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));

function run(nodes, ctx) {
  return nodes.map((n) => {
    if (n.text !== undefined) return n.text;
    if (n.block === 'if') return run(truthy(lookup(ctx, n.path)) ? n.body : n.other, ctx);
    if (n.block === 'each') return (lookup(ctx, n.path) || []).map((item) => run(n.body, item)).join('');
    return escape(lookup(ctx, n.path.trim()));
  }).join('');
}

export const renderTemplate = (template, ctx) => run(parse(template.split(/(\{\{[^}]*\}\})/).filter(Boolean), { i: 0 }, []), ctx);

// Replaces what is inside <div data-content-region="name"> … </div>, keeping nested divs balanced.
function fillRegion(html, region, inner) {
  const open = html.indexOf(`data-content-region="${region}"`);
  if (open < 0) return html;
  const start = html.indexOf('>', open) + 1;
  const tags = /<div\b|<\/div>/g;
  tags.lastIndex = start;
  let depth = 1;
  let m;
  while ((m = tags.exec(html))) {
    depth += m[0] === '</div>' ? -1 : 1;
    if (depth === 0) return html.slice(0, start) + inner + html.slice(m.index);
  }
  return html;
}

// Runs first in the preview: product lookups go through this Worker, links don't leave the page, and the
// admin can scroll the preview to the part being edited.
const bootScript = (graphqlUrl) => `<script>(function(){
var G=${JSON.stringify(graphqlUrl)},f=window.fetch;
window.fetch=function(u,o){var s=typeof u==='string'?u:(u&&u.url)||'';if(s==='/graphql'||s===${JSON.stringify(`${STORE_ORIGIN}/graphql`)}){if(typeof u==='string')return f.call(window,G,o);var r=u;return r.text().then(function(b){return f.call(window,G,{method:r.method,headers:r.headers,body:b});});}return f.call(this,u,o);};
['localStorage','sessionStorage'].forEach(function(k){try{window[k].length}catch(e){var m={};try{Object.defineProperty(window,k,{configurable:true,value:{getItem:function(x){return x in m?m[x]:null},setItem:function(x,v){m[x]=String(v)},removeItem:function(x){delete m[x]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}})}catch(e2){}}});
try{document.cookie}catch(e){var jar={};try{Object.defineProperty(document,'cookie',{configurable:true,get:function(){return Object.keys(jar).map(function(k){return k+'='+jar[k]}).join('; ')},set:function(v){var kv=String(v).split(';')[0],i=kv.indexOf('=');if(i>0)jar[kv.slice(0,i).trim()]=kv.slice(i+1)}})}catch(e2){}}
var go=function(sel,instant){var t=document.querySelector(sel);if(t)window.scrollTo({top:t.getBoundingClientRect().top+window.scrollY-90,behavior:instant?'auto':'smooth'});return t;};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';e.preventDefault();var i=h.indexOf('#');if(i>=0&&h.length>i+1)go(h.slice(i));},true);
document.addEventListener('submit',function(e){e.preventDefault();},true);
window.addEventListener('message',function(e){var d=e.data||{};if(d.ptScrollTo){var t=go(d.ptScrollTo,d.instant),sel=d.ptScrollTo,y0;[700,1600,3000].forEach(function(ms){setTimeout(function(){y0=window.scrollY;var el=document.querySelector(sel);if(el&&Math.abs(el.getBoundingClientRect().top-90)>40&&!window.__ptUserScrolled)go(sel,true);},ms);});if(t&&!d.instant){t.classList.remove('preview-flash');void t.offsetWidth;t.classList.add('preview-flash');}}if(typeof d.ptScrollY==='number')window.scrollTo(0,d.ptScrollY);});
['wheel','touchstart','keydown'].forEach(function(n){window.addEventListener(n,function(){window.__ptUserScrolled=true;},{passive:true});});
var last=0;window.addEventListener('scroll',function(){var n=Date.now();if(n-last<120)return;last=n;parent.postMessage({ptPreviewScroll:window.scrollY},'*');},{passive:true});
})();</script><style>/* reCAPTCHA only works on the store's own address, so it's hidden in the preview. */.g-recaptcha,iframe[src*="recaptcha"]{visibility:hidden!important}.preview-flash{animation:pt-preview-flash 1.4s ease}@keyframes pt-preview-flash{0%,100%{box-shadow:none}30%{box-shadow:0 0 0 4px rgba(200,71,79,.55)}}</style>`;

// Which store page each Content tab view shows.
const PAGE_PATHS = { home: '/', footer: '/', shipping: '/shipping-returns/', contact: '/contact-us/', blog: '/blog/' };

// Shipping, Contact and Blog are BigCommerce pages (not content slots), so their unsaved title and text
// are put in by a small script once the page has loaded.
function pageScript(view, draft) {
  let change = null;
  if (view === 'shipping' && draft.shipping) change = { title: String(draft.shipping.title || ''), body: shippingHtml(draft.shipping.sections), bodySel: '.pt-page-body' };
  if (view === 'contact' && draft.contact) change = { title: String(draft.contact.title || ''), body: `<p>${escapeHtml(String(draft.contact.intro || ''))}</p>`, bodySel: '.contact-intro' };
  if (view === 'blog' && draft.blog) change = { title: String(draft.blog.title || '') };
  if (!change) return '';
  const data = JSON.stringify(change).replace(/</g, '\\u003c');
  return `<script>document.addEventListener('DOMContentLoaded',function(){var c=${data};var h=document.querySelector('.page-heading, .contact-title');if(h&&c.title)h.textContent=c.title;if(c.bodySel){var b=document.querySelector(c.bodySel);if(b)b.innerHTML=c.body;}});</script>`;
}

// draft: the Content tab's unsaved copy (announcement, home, footer, promos, pages); featuredIds: the saved picks.
export async function previewHtml(env, origin, draft, featuredIds, view = 'home') {
  const res = await fetch(`${STORE_ORIGIN}${PAGE_PATHS[view] || '/'}`, { headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (Pink Tomato admin preview)' } });
  if (!res.ok) throw new Error(`store ${res.status}`);
  let html = await res.text();

  const ids = (Array.isArray(featuredIds) ? featuredIds : []).filter((n) => Number.isInteger(n) && n > 0).slice(0, 8).join(',');
  for (const key of ['announcement', 'home', 'footer', 'promos']) {
    if (!draft?.[key]) continue;
    let settings;
    try { settings = widgetSettings(key, draft[key], origin, ids); } catch { continue; } // e.g. a photo still uploading
    for (const [slot, ctx] of Object.entries(settings)) {
      if (!SLOTS[slot]) continue;
      // data-widget-id tells the theme's .pt-slot to hide its built-in version, as a saved widget does.
      html = fillRegion(html, SLOTS[slot].region, `<div data-widget-id="preview">${renderTemplate(SLOTS[slot].template, ctx)}</div>`);
    }
  }

  const head = `<base href="${STORE_ORIGIN}/">${bootScript(`${origin}/preview-graphql`)}${pageScript(view, draft || {})}`;
  return html.replace(/<head([^>]*)>/i, (m) => m + head);
}

// The store's product lookups from the preview frame (its origin is "null", which the store's
// GraphQL would refuse). Only storefront GraphQL, with the page's own storefront token.
export async function previewGraphql(request) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return new Response('Not found', { status: 404, headers: cors });
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer [\w.-]+$/.test(auth)) return new Response('Not allowed', { status: 401, headers: cors });
  // Product lookups only: no mutations (sign-in, cart, ...) through this public relay, and no huge bodies.
  const body = await request.text();
  if (body.length > 20000 || /\bmutation\b/i.test(body)) return new Response('Not allowed', { status: 403, headers: cors });
  const res = await fetch(`${STORE_ORIGIN}/graphql`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json', Origin: STORE_ORIGIN },
    body,
  });
  return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
