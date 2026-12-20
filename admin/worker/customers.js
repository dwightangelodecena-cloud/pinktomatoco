import { AdminError } from './bigcommerce.js';
import { STORE_ORIGIN } from './preview.js';
// Customers, newsletter subscribers and product reviews.
export async function listCustomers(bc, adminIds = []) {
  const customers = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const { data, meta } = await bc.get(`/v3/customers?limit=250&page=${page}&sort=date_created:desc`);
    customers.push(...data);
    pages = meta.pagination.total_pages;
  }
  return customers.map((c) => ({
    id: c.id,
    name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.email,
    email: c.email,
    joined: c.date_created,
    // Admin accounts (the shop's Admin button) can't be deleted from here.
    protected: adminIds.includes(c.id),
  }));
}

export async function listSubscribers(bc) {
  const subscribers = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const { data, meta } = await bc.get(`/v3/customers/subscribers?limit=250&page=${page}`);
    subscribers.push(...data);
    pages = meta.pagination.total_pages;
  }
  return subscribers
    .map((s) => ({ id: s.id, email: s.email, name: [s.first_name, s.last_name].filter(Boolean).join(' '), created_at: s.date_created }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

// Product reviews. BigCommerce keeps them per product, and a product's reviews_count leaves out
// reviews still waiting for approval, so every product has to be asked. The free Cloudflare plan
// allows 50 calls to BigCommerce per request, so each request covers one slice of the catalog
// (REVIEW_SLICE products plus one call for the slice itself); the admin page asks for every slice.
const REVIEW_SLICE = 40;
// Cloudflare keeps at most 6 connections open at once, so more at a time would only queue.
const AT_ONCE = 6;
export const REVIEW_STATUSES = ['approved', 'pending', 'disapproved'];

async function eachLimited(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function reviewsOf(bc, productId) {
  const reviews = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const { data, meta } = await bc.get(`/v3/catalog/products/${productId}/reviews?limit=250&page=${page}`);
    reviews.push(...data);
    pages = meta.pagination.total_pages;
  }
  return reviews;
}

const toAdminReview = (r, p) => ({
  id: r.id,
  product_id: p.id,
  product_name: p.name,
  product_url: `${STORE_ORIGIN}${p.custom_url.url}`,
  product_visible: p.is_visible,
  thumbnail: p.primary_image?.url_thumbnail || '',
  title: r.title,
  text: r.text,
  rating: r.rating,
  name: r.name,
  email: r.email,
  date: r.date_reviewed || r.date_created,
  status: r.status,
});

// One slice of the catalog (page 1, 2, ...) and every review on those products, newest first.
export async function listReviews(bc, page = 1) {
  const { data: products, meta } = await bc.get(`/v3/catalog/products?limit=${REVIEW_SLICE}&page=${page}&sort=id&include=primary_image&include_fields=id,name,custom_url,is_visible`);
  const lists = await eachLimited(products, AT_ONCE, (p) => reviewsOf(bc, p.id));
  const reviews = lists.flatMap((list, i) => list.map((r) => toAdminReview(r, products[i])))
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  return { reviews, page, pages: meta.pagination.total_pages };
}

// Show (approved), hide (disapproved) or put back to waiting (pending). Answers with the review's new status.
export async function setReviewStatus(bc, productId, id, status) {
  if (!REVIEW_STATUSES.includes(status)) throw new AdminError('Unknown review status.');
  const { data } = await bc.put(`/v3/catalog/products/${productId}/reviews/${id}`, { status });
  return { id: data.id, status: data.status };
}

export const deleteReview = (bc, productId, id) => bc.delete(`/v3/catalog/products/${productId}/reviews/${id}`);

// Deletes one customer account (their orders stay in BigCommerce). Admin accounts are refused.
export async function deleteCustomer(bc, id, adminIds = []) {
  if (adminIds.includes(id)) throw new AdminError('Admin accounts can\x27t be deleted from here.');
  await bc.delete(`/v3/customers?id:in=${id}`);
  return { ok: true };
}
