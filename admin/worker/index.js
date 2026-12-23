// Pink Tomato admin: a private BigCommerce app on Cloudflare Workers.
// BigCommerce calls /auth on install, /load each time the app opens, and /uninstall.
// The React screens (built into ./dist) call /api/* with the session from /load.
import { AdminError, client, storeToken } from './bigcommerce.js';
import { createSession, readSession, verifyBigCommerceJwt } from './crypto.js';
import { createProduct, deleteCategory, deleteProduct, listAdminProducts, listCategories, saveCategory, setProductVisible, updateProduct } from './catalog.js';
import { deleteMethod, deleteTaxRate, deleteZone, getPayments, getShipping, getTax, saveMethod, saveTaxRate, saveZone } from './checkout-settings.js';
import { SETTABLE_STATUSES, countOrdersToHandle, getOrderDetails, listOrders, salesSummary, setOrderStatus } from './orders.js';
import { deleteCustomer, deleteReview, listCustomers, listReviews, listSubscribers, setReviewStatus } from './customers.js';
import { checkPin, pinStatus, resetPin, sendPinReset, setPin } from './pin.js';
import { saveUpload, serveUpload } from './media.js';
import { getContent, saveContent } from './content.js';
import { verifyRoute } from './verify.js';
import { previewGraphql, previewHtml } from './preview.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const isId = (n) => Number.isInteger(n) && n > 0;
// A control-panel token (load, uninstall, remove_user) for this store. Any shop customer can get a token
// signed with the same secret ("current_customer"), which must never pass here.
const fromControlPanel = (claims, env) => Boolean(claims?.user) && claims.operation !== 'current_customer'
  && String(claims.sub || '').replace('stores/', '') === env.STORE_HASH;

// The admin page reads its session from the address fragment, which never reaches a server log.
const openAdmin = (url, session) => Response.redirect(new URL(`/#session=${encodeURIComponent(session)}`, url).toString(), 302);

async function auth(request, env) {
  const url = new URL(request.url);
  const response = await fetch('https://login.bigcommerce.com/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_id: env.BC_CLIENT_ID,
      client_secret: env.BC_CLIENT_SECRET,
      code: url.searchParams.get('code'),
      context: url.searchParams.get('context'),
      scope: url.searchParams.get('scope'),
      grant_type: 'authorization_code',
      redirect_uri: `${url.origin}/auth`,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) return new Response('The app could not be installed. Please try again.', { status: 401 });
  const storeHash = String(body.context || '').replace('stores/', '');
  if (storeHash !== env.STORE_HASH) return new Response('This app is only for the Pink Tomato store.', { status: 403 });
  await env.STORE.put(`token:${storeHash}`, body.access_token);
  return openAdmin(request.url, await createSession(env, { storeHash, user: body.user }));
}

async function load(request, env) {
  const claims = await verifyBigCommerceJwt(new URL(request.url).searchParams.get('signed_payload_jwt'), env);
  if (!fromControlPanel(claims, env)) return new Response('Please open the admin from the BigCommerce control panel.', { status: 401 });
  return openAdmin(request.url, await createSession(env, { storeHash: env.STORE_HASH, user: claims.user }));
}

async function uninstall(request, env) {
  const claims = await verifyBigCommerceJwt(new URL(request.url).searchParams.get('signed_payload_jwt'), env);
  if (!fromControlPanel(claims, env)) return new Response('Not allowed', { status: 401 });
  await env.STORE.delete(`token:${env.STORE_HASH}`);
  return new Response('Uninstalled');
}

// With several users allowed, BigCommerce tells the app when a user loses access. Nothing is stored
// per user (each visit gets a fresh 12-hour session from /load), so this only confirms the call is genuine.
async function removeUser(request, env) {
  const claims = await verifyBigCommerceJwt(new URL(request.url).searchParams.get('signed_payload_jwt'), env);
  const ok = fromControlPanel(claims, env);
  return new Response(ok ? 'OK' : 'Not allowed', { status: ok ? 200 : 401 });
}

// The shop's Admin button. The storefront asks BigCommerce for a "current customer" token, signed with
// this app's client secret, and posts it here. Only the customer accounts in ADMIN_CUSTOMER_IDS get in.
// The client ID is public (it is only an app name), so the shop may read it from /shop-login/config.
const shopCors = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };

async function shopLogin(request, env) {
  if (request.method === 'GET') return new Response(JSON.stringify({ clientId: env.BC_CLIENT_ID }), { headers: shopCors });
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/shop-login') return new Response('Not found', { status: 404 });
  const form = await request.formData().catch(() => null);
  let token = String(form?.get('token') || '').trim();
  // BigCommerce may answer as {"token": "..."}
  if (token.startsWith('{')) { try { token = String(JSON.parse(token).token || ''); } catch { token = ''; } }
  const claims = await verifyBigCommerceJwt(token, env);
  const allowed = String(env.ADMIN_CUSTOMER_IDS || '').split(',').map((s) => Number(s.trim())).filter(Boolean);
  const customer = claims?.customer;
  if (!claims || claims.operation !== 'current_customer' || claims.store_hash !== env.STORE_HASH || !allowed.includes(Number(customer?.id))) {
    // Why it was refused, without the token itself. Read with `npx wrangler tail`.
    let unverified = null;
    try { unverified = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { /* not a JWT */ }
    console.log('shop-login refused', JSON.stringify({
      looksLikeJwt: token.split('.').length === 3,
      alg: (() => { try { return JSON.parse(atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).alg; } catch { return null; } })(),
      startsWith: token.slice(0, 15).replace(/[A-Za-z0-9_-]{10,}/g, '…'),
      signatureOk: Boolean(claims),
      audMatches: unverified ? unverified.aud === env.BC_CLIENT_ID : null,
      operation: unverified?.operation,
      storeHash: unverified?.store_hash,
      customerId: unverified?.customer?.id,
      expired: unverified?.exp ? unverified.exp < Date.now() / 1000 : null,
      keys: unverified ? Object.keys(unverified) : null,
    }));
    return new Response('This account cannot open the admin. Sign in on the shop with an admin account and try again.', { status: 403 });
  }
  return openAdmin(request.url, await createSession(env, { storeHash: env.STORE_HASH, user: { email: customer.email } }));
}

// Local development only: opens the admin without BigCommerce, using the token in .dev.vars.
async function devLogin(request, env) {
  const { hostname } = new URL(request.url);
  if (env.DEV_MODE !== '1' || !['localhost', '127.0.0.1'].includes(hostname)) return new Response('Not found', { status: 404 });
  return openAdmin(request.url, await createSession(env, { storeHash: env.STORE_HASH, user: { email: 'local developer' } }));
}

const adminIds = (env) => String(env.ADMIN_CUSTOMER_IDS || '').split(',').map((s) => Number(s.trim())).filter(Boolean);

async function api(request, env, path) {
  const session = await readSession(request, env);
  if (!session) return json({ error: 'Your session has ended. Open the admin again from the BigCommerce control panel.' }, 401);
  if (request.method === 'POST' && path === '/api/images') {
    const saved = await saveUpload(request, env);
    return json(saved, saved.error ? 400 : 200);
  }
  const bc = client(env, await storeToken(env));
  const url = new URL(request.url);
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : null;

  switch (`${request.method} ${path}`) {
    case 'GET /api/me': return json({ email: session.email, store: env.STORE_HASH });
    case 'GET /api/counts': {
      // Reviews waiting for approval are counted by the admin page from /api/reviews: asking every
      // product for its reviews would not fit in this request's limit of calls to BigCommerce.
      const [pendingOrders, subscribers, customers] = await Promise.all([
        countOrdersToHandle(bc),
        bc.get('/v3/customers/subscribers?limit=1'),
        bc.get('/v3/customers?limit=1'),
      ]);
      return json({
        pendingOrders,
        subscribers: subscribers.meta.pagination.total,
        customers: customers.meta.pagination.total,
      });
    }

    case 'GET /api/products': return json(await listAdminProducts(bc));
    case 'POST /api/products': {
      const { action, id, product, isVisible } = body;
      if (action === 'create') return json(await createProduct(bc, env, product));
      if (!isId(id)) return json({ error: 'Unknown product.' }, 400);
      if (action === 'update') return json(await updateProduct(bc, id, product));
      if (action === 'visibility') { await setProductVisible(bc, id, isVisible); return json({ ok: true }); }
      if (action === 'delete') { await deleteProduct(bc, id); return json({ ok: true }); }
      return json({ error: 'Unknown action.' }, 400);
    }

    case 'GET /api/categories': return json(await listCategories(bc));
    case 'POST /api/categories': {
      if (body.action === 'save') return json(await saveCategory(bc, body.category));
      if (body.action === 'delete' && isId(body.id)) { await deleteCategory(bc, body.id); return json({ ok: true }); }
      return json({ error: 'Unknown action.' }, 400);
    }

    case 'GET /api/shipping': return json(await getShipping(bc));
    case 'POST /api/shipping': {
      const { action, zoneId, id } = body;
      if (action === 'saveZone') return json(await saveZone(bc, body.zone));
      if (action === 'deleteZone' && isId(id)) { await deleteZone(bc, id); return json({ ok: true }); }
      if (action === 'saveMethod' && isId(zoneId)) return json(await saveMethod(bc, zoneId, body.method));
      if (action === 'deleteMethod' && isId(zoneId) && isId(id)) { await deleteMethod(bc, zoneId, id); return json({ ok: true }); }
      return json({ error: 'Unknown action.' }, 400);
    }
    case 'GET /api/payments': return json(await getPayments(bc));
    case 'GET /api/tax': return json(await getTax(bc));
    case 'POST /api/tax': {
      if (body.action === 'save') return json(await saveTaxRate(bc, body.rate));
      if (body.action === 'delete' && isId(body.id)) { await deleteTaxRate(bc, body.id); return json({ ok: true }); }
      return json({ error: 'Unknown action.' }, 400);
    }

    case 'GET /api/orders': {
      const id = Number(url.searchParams.get('id'));
      if (isId(id)) return json(await getOrderDetails(bc, id));
      return json(await listOrders(bc, Math.max(1, Number(url.searchParams.get('page')) || 1)));
    }
    case 'POST /api/orders': {
      const { id, statusId } = body;
      if (!isId(id) || !SETTABLE_STATUSES.includes(statusId)) return json({ error: 'That status change is not allowed.' }, 400);
      await setOrderStatus(bc, id, statusId);
      return json({ ok: true });
    }
    case 'GET /api/sales': {
      const days = Math.min(365, Math.max(1, Number(url.searchParams.get('days')) || 90));
      return json(await salesSummary(bc, new Date(Date.now() - days * 864e5).toUTCString()));
    }

    case 'GET /api/content': return json(await getContent(env, bc));
    case 'POST /api/content': {
      if (!Array.isArray(body.pages) || body.pages.length === 0) return json({ error: 'Nothing to save.' }, 400);
      return json(await saveContent(bc, env, url.origin, body.pages));
    }
    // The Content tab's preview: the live homepage with the unsaved edits in it.
    case 'POST /api/content/preview': {
      try {
        return json({ html: await previewHtml(env, url.origin, body.draft || {}, body.featuredIds, String(body.view || 'home')) });
      } catch (err) {
        console.error(err);
        return json({ error: 'The store could not be reached for the preview. Please try again.' }, 502);
      }
    }
    case 'GET /api/customers': return json(await listCustomers(bc, adminIds(env)));
    case 'POST /api/customers': {
      // Deleting needs the admin's security code (Profile tab).
      if (body.action !== 'delete' || !isId(body.id)) return json({ error: 'Unknown action.' }, 400);
      await checkPin(env, session.email, String(body.pin || ''));
      return json(await deleteCustomer(bc, Number(body.id), adminIds(env)));
    }
    case 'GET /api/profile': return json({ email: session.email, ...(await pinStatus(env, session.email)) });
    case 'POST /api/profile': {
      if (body.action === 'setPin') return json(await setPin(env, session.email, { current: String(body.current || ''), next: String(body.next || '') }));
      if (body.action === 'sendReset') return json(await sendPinReset(env, session.email));
      if (body.action === 'resetPin') return json(await resetPin(env, session.email, { code: String(body.code || ''), next: String(body.next || '') }));
      return json({ error: 'Unknown action.' }, 400);
    }
    case 'GET /api/subscribers': return json(await listSubscribers(bc));
    // One slice of the catalog's reviews (?page=1, 2, ...); the answer says how many slices there are.
    case 'GET /api/reviews': return json(await listReviews(bc, Math.max(1, Number(url.searchParams.get('page')) || 1)));
    case 'POST /api/reviews': {
      const { action, productId, id } = body;
      if (!isId(productId) || !isId(id)) return json({ error: 'Unknown review.' }, 400);
      if (action === 'show') return json(await setReviewStatus(bc, productId, id, 'approved'));
      if (action === 'hide') return json(await setReviewStatus(bc, productId, id, 'disapproved'));
      if (action === 'delete') { await deleteReview(bc, productId, id); return json({ ok: true }); }
      return json({ error: 'Unknown action.' }, 400);
    }
    default: return json({ error: 'Not found' }, 404);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/auth') return await auth(request, env);
      if (pathname === '/load') return await load(request, env);
      if (pathname === '/uninstall') return await uninstall(request, env);
      if (pathname === '/remove_user') return await removeUser(request, env);
      if (pathname === '/dev-login') return await devLogin(request, env);
      if (pathname === '/shop-login' || pathname === '/shop-login/config') return await shopLogin(request, env);
      if (pathname.startsWith('/verify/')) return await verifyRoute(request, env, pathname, async () => client(env, await storeToken(env)));
      if (pathname === '/preview-graphql') return await previewGraphql(request);
      if (pathname.startsWith('/media/')) return await serveUpload(env, pathname.slice(7));
      if (pathname.startsWith('/api/')) return await api(request, env, pathname);
      return env.ASSETS.fetch(request);
    } catch (err) {
      if (err instanceof AdminError) return json({ error: err.message }, 409);
      console.error(err);
      return json({ error: 'BigCommerce could not complete that. Please try again.' }, 502);
    }
  },
};
