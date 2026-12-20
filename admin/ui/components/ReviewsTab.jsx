import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deleteReview, getAdminReviews, hideReview, showReview } from '../lib/adminApi.js';
import { CheckIcon, CloseIcon, EyeIcon, EyeOffIcon, Star, TrashIcon } from '../Icons.jsx';
import { Avatar, EmptyState, Filter, Loading, Panel, Problem, formatDate, useAdminData, useToast } from './shared.jsx';

// BigCommerce's review statuses, in the owner's words.
const STATUS = {
  pending: { label: 'Waiting for approval', tone: 'is-waiting' },
  approved: { label: 'Showing', tone: 'is-showing' },
  disapproved: { label: 'Hidden', tone: 'is-hidden' },
};
const FILTERS = [
  { value: 'waiting', label: 'Waiting for approval', status: 'pending' },
  { value: 'showing', label: 'Showing', status: 'approved' },
  { value: 'hidden', label: 'Hidden', status: 'disapproved' },
  { value: 'all', label: 'All' },
];
const EMPTY = {
  waiting: { title: "You're all caught up", text: 'New reviews wait here until you choose to show or hide them.' },
  showing: { title: 'No reviews are showing yet', text: 'Tap "Show on website" on a review to put it on your shop.' },
  hidden: { title: 'Nothing is hidden', text: "Reviews you hide stay here, so you can show them again later." },
};
const quote = (r) => (r.title ? `"${r.title}"` : 'this review');

const Stars = ({ rating }) => (
  <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} filled={n <= rating} size={16} />)}
  </span>
);

// "Delete this review?" Names the review, so the right one goes.
function DeleteReview({ review, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const keep = useRef(null);

  useEffect(() => {
    keep.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const remove = async () => {
    setBusy(true);
    if (!(await onConfirm())) setBusy(false);
  };

  return createPortal(
    <div className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="delete-review-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="admin-modal-card">
        <button type="button" className="admin-modal-close" aria-label="Close" onClick={onClose}><CloseIcon size={18} /></button>
        <span className="admin-modal-icon is-danger" aria-hidden="true"><TrashIcon size={24} /></span>
        <h3 id="delete-review-title">Delete {quote(review)} by {review.name || 'a customer'}?</h3>
        <p>
          The review is removed for good. <strong>This can't be undone.</strong> If you only want customers not
          to see it, tap "Hide" instead; you can show it again later.
        </p>
        <div className="admin-modal-who">
          <Avatar name={review.name} />
          <span className="admin-person">
            <strong>{review.name || 'A customer'}</strong>
            <small>{review.product_name} · {formatDate(review.date)}</small>
          </span>
          <Stars rating={review.rating} />
        </div>
        <div className="admin-modal-actions">
          <button type="button" ref={keep} className="button button-secondary button-small" onClick={onClose}>Keep review</button>
          <button type="button" className="button button-small admin-danger-button" disabled={busy} onClick={remove}>
            <TrashIcon size={16} /> {busy ? 'Deleting…' : 'Delete review'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function ReviewsTab({ patchCounts }) {
  const { data: reviews, setData, error, reload } = useAdminData(getAdminReviews);
  const [filter, setFilter] = useState(null);
  // Cards changed while looking at a list stay in it (with their new status) until another list is picked.
  const [kept, setKept] = useState([]);
  const [busy, setBusy] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [toastElement, toast] = useToast();

  const count = (status) => (reviews || []).filter((r) => r.status === status).length;
  const waiting = count('pending');

  // Opens on "Waiting for approval" when there are any, otherwise on "All".
  useEffect(() => {
    if (reviews && !filter) setFilter(waiting ? 'waiting' : 'all');
  }, [reviews, filter, waiting]);
  // Keeps the menu's badge in step with this page.
  useEffect(() => {
    if (reviews) patchCounts?.({ waitingReviews: waiting });
  }, [reviews, waiting, patchCounts]);

  const pick = (value) => {
    setKept([]);
    setFilter(value);
  };

  const setStatus = async (r, action) => {
    setBusy({ id: r.id, action });
    try {
      const { status } = await (action === 'show' ? showReview : hideReview)(r);
      setData((list) => list.map((x) => (x.id === r.id ? { ...x, status } : x)));
      setKept((ids) => [...ids, r.id]);
      toast(status === 'approved' ? 'Review is now showing on your website.' : 'Review hidden. Customers won’t see it.');
    } catch (err) {
      toast(`That didn’t save: ${err.message}`, 'error');
    }
    setBusy(null);
  };

  const remove = async () => {
    const r = deleting;
    try {
      await deleteReview(r);
      setData((list) => list.filter((x) => x.id !== r.id));
      setDeleting(null);
      toast('Review deleted.');
      return true;
    } catch (err) {
      toast(`The review wasn’t deleted: ${err.message}`, 'error');
      return false;
    }
  };

  const active = FILTERS.find((f) => f.value === filter);
  const shown = (reviews || []).filter((r) => !active?.status || r.status === active.status || kept.includes(r.id));

  return (
    <Panel
      title="Reviews"
      icon={<Star size={22} />}
      intro="Only reviews marked Showing appear on your website. Hide any review you don't want customers to see."
    >
      {reviews && reviews.length > 0 && filter && (
        <div className="admin-reviews-filters">
          <Filter
            label="Show reviews"
            value={filter}
            onChange={pick}
            options={FILTERS.map((f) => ({ value: f.value, label: f.label, count: f.status ? count(f.status) : reviews.length }))}
          />
        </div>
      )}
      {error && (
        <div className="admin-reviews-problem">
          <Problem>The reviews couldn’t load. {error}</Problem>
          <button type="button" className="button button-secondary button-small" onClick={reload}>Try again</button>
        </div>
      )}
      {!reviews && !error && <Loading />}
      {reviews && reviews.length === 0 && (
        <EmptyState icon={<Star size={28} />} title="No reviews yet">
          When a customer reviews one of your products, it shows up here first, so you can read it before anyone else sees it.
        </EmptyState>
      )}
      {reviews && reviews.length > 0 && shown.length === 0 && EMPTY[filter] && (
        <EmptyState icon={<CheckIcon size={28} />} title={EMPTY[filter].title}>{EMPTY[filter].text}</EmptyState>
      )}
      <div className="admin-list admin-reviews">
        {shown.map((r) => {
          const status = STATUS[r.status] || STATUS.pending;
          const working = busy?.id === r.id;
          return (
            <article key={r.id} className={`admin-card admin-review ${status.tone}`}>
              <div className="admin-review-head">
                <Stars rating={r.rating} />
                <span className={`admin-review-status ${status.tone}`}>{status.label}</span>
              </div>
              {r.title && <h3>{r.title}</h3>}
              {r.text && <p className="admin-review-text">{r.text}</p>}
              <p className="admin-review-by">
                <strong>{r.name || 'A customer'}</strong>
                <span>{formatDate(r.date)}</span>
                {r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}
              </p>
              <a className="admin-review-product" href={r.product_url} target="_blank" rel="noreferrer">
                {r.thumbnail ? <img src={r.thumbnail} alt="" loading="lazy" /> : <span className="admin-review-noimg" aria-hidden="true" />}
                <span>
                  <strong>{r.product_name}</strong>
                  {!r.product_visible && <small>This product is hidden from the shop</small>}
                </span>
              </a>
              <div className="admin-actions">
                {r.status !== 'approved' && (
                  <button type="button" className="button button-primary button-small" disabled={working} onClick={() => setStatus(r, 'show')}>
                    <EyeIcon size={16} /> {working && busy.action === 'show' ? 'Saving…' : 'Show on website'}
                  </button>
                )}
                {r.status !== 'disapproved' && (
                  <button type="button" className="button button-secondary button-small" disabled={working} onClick={() => setStatus(r, 'hide')}>
                    <EyeOffIcon size={16} /> {working && busy.action === 'hide' ? 'Saving…' : 'Hide'}
                  </button>
                )}
                <button type="button" className="link-button admin-delete" disabled={working} onClick={() => setDeleting(r)}>
                  <TrashIcon size={15} /> Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {deleting && <DeleteReview review={deleting} onClose={() => setDeleting(null)} onConfirm={remove} />}
      {toastElement}
    </Panel>
  );
}
