// The admin screens' calls, now answered by the Cloudflare Worker instead of Supabase and Vercel.
import { api, session } from '../api.js';

// Statuses the admin can set. Refunds stay in BigCommerce, where the money is handled.
export const ORDER_STATUSES = [
  { id: 1, label: 'Pending', group: 'pending' },
  { id: 7, label: 'Awaiting Payment', group: 'pending' },
  { id: 11, label: 'Awaiting Fulfillment', group: 'paid' },
  { id: 9, label: 'Awaiting Shipment', group: 'paid' },
  { id: 2, label: 'Shipped', group: 'shipped' },
  { id: 10, label: 'Completed', group: 'completed' },
  { id: 5, label: 'Cancelled', group: 'cancelled' },
];

export const ORDER_FILTERS = [
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'To ship' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const STORE_URL = 'https://pinktomatoco.com';

// Badges and Dashboard figures. Reviews waiting for approval are counted from the reviews themselves.
export async function getCounts() {
  const [counts, reviews] = await Promise.all([api('/api/counts'), recentReviews().catch(() => null)]);
  return { ...counts, waitingReviews: reviews ? reviews.filter((r) => r.status === 'pending').length : 0 };
}

// One page of orders (25), newest first. Items and delivery load when an order is opened.
export const getOrderPage = (page = 1) => api(`/api/orders?page=${page}`);
export const getOrderDetails = (id) => api(`/api/orders?id=${id}`);
export const setOrderStatus = (id, statusId) => api('/api/orders', { id, statusId });

// Orders from the last `days` days, for the Dashboard, Sales and Customers tabs.
export const getRecentOrders = (days = 90) => api(`/api/sales?days=${days}`).then((r) => r.orders);

export const getCustomers = () => api('/api/customers');
export const getSubscribers = () => api('/api/subscribers');
export const deleteCustomer = (id, pin) => api('/api/customers', { action: 'delete', id, pin });
// Profile: the admin's 6-digit security code, asked for before deleting a customer.
export const getProfile = () => api('/api/profile');
export const setPin = (current, next) => api('/api/profile', { action: 'setPin', current, next });
export const sendPinReset = () => api('/api/profile', { action: 'sendReset' });
export const resetPin = (code, next) => api('/api/profile', { action: 'resetPin', code, next });

export const getAdminProducts = () => api('/api/products');
export const saveProduct = (id, product) => api('/api/products', id ? { action: 'update', id, product } : { action: 'create', product });
export const setProductVisible = (id, isVisible) => api('/api/products', { action: 'visibility', id, isVisible });
export const deleteProduct = (id) => api('/api/products', { action: 'delete', id });

export const getCategories = () => api('/api/categories');
export const saveCategory = (category) => api('/api/categories', { action: 'save', category });
export const deleteCategory = (id) => api('/api/categories', { action: 'delete', id });

// Shipping, Payments & Tax tab.
export const getShipping = () => api('/api/shipping');
export const saveZone = (zone) => api('/api/shipping', { action: 'saveZone', zone });
export const deleteZone = (id) => api('/api/shipping', { action: 'deleteZone', id });
export const saveMethod = (zoneId, method) => api('/api/shipping', { action: 'saveMethod', zoneId, method });
export const deleteMethod = (zoneId, id) => api('/api/shipping', { action: 'deleteMethod', zoneId, id });
export const getPayments = () => api('/api/payments');
export const getTax = () => api('/api/tax');
export const saveTaxRate = (rate) => api('/api/tax', { action: 'save', rate });
export const deleteTaxRate = (id) => api('/api/tax', { action: 'delete', id });
export const CONTROL_PANEL = 'https://store-v7sdscf7vw.mybigcommerce.com/manage';

// Every review on every product, newest first. The Worker answers one slice of the catalog at a time
// (its limit of calls to BigCommerce), so the first slice says how many more to ask for at once.
async function loadAllReviews() {
  const first = await api('/api/reviews?page=1');
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.pages - 1) }, (_, i) => api(`/api/reviews?page=${i + 2}`)));
  return [first, ...rest].flatMap((r) => r.reviews).sort((a, b) => new Date(b.date) - new Date(a.date));
}
// Loading every review takes one call to BigCommerce per product, so the menu badge reuses a load
// from the last minute (e.g. the Reviews tab's own) instead of asking again straight away.
let lastReviews = null;
export function getAdminReviews() {
  const promise = loadAllReviews();
  lastReviews = { at: Date.now(), promise };
  promise.catch(() => { lastReviews = null; });
  return promise;
}
const recentReviews = () => (lastReviews && Date.now() - lastReviews.at < 60000 ? lastReviews.promise : getAdminReviews());
// Show on the website (approved), hide (disapproved) or delete. Show and hide answer with the new status.
const reviewAction = (action) => (review) => {
  lastReviews = null;
  return api('/api/reviews', { action, productId: review.product_id, id: review.id });
};
export const showReview = reviewAction('show');
export const hideReview = reviewAction('hide');
export const deleteReview = reviewAction('delete');

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Content tab: saved wording and photos for each section (missing sections use the built-in wording).
export const getContent = () => api('/api/content');
export const saveContent = (pages) => api('/api/content', { pages });
// The live homepage with these unsaved edits in it, as HTML for the preview frame.
export const getContentPreview = (draft, featuredIds, view) => api('/api/content/preview', { draft, featuredIds, view }).then((r) => r.html);

// Returns a web address for the photo. Product photos are copied by BigCommerce, so they're kept
// for a week; Content tab photos are shown on the store from this address, so they're kept (keep).
export async function uploadImage(file, keep = false) {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Please choose a JPG, PNG or WebP photo.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('That photo is over 5 MB. Please choose a smaller one.');
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(keep ? '/api/images?keep=1' : '/api/images', { method: 'POST', headers: { Authorization: `Bearer ${session()}` }, body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The photo could not be uploaded. Please try again.');
  return result.url;
}
