import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CartIcon, FlameIcon, LeafIcon, MapPinIcon, MenuIcon, MonitorIcon, PaymentIcons, PhoneIcon, SearchIcon, ShieldCheckIcon, UserIcon,
} from '../Icons.jsx';
import { getContentPreview } from '../lib/adminApi.js';
import '../promos.css';

const WIDTHS = { computer: 1280, phone: 390 };
const ANNOUNCEMENT_ICONS = [MapPinIcon, LeafIcon, FlameIcon, ShieldCheckIcon];

// Where each editor section is on the live homepage, so the preview can scroll to it.
const LIVE_TARGETS = {
  top: '.announcement-bar', hero: '.showcase', values: '.value-props', products: '#featured-candles',
  promos: '[data-pt-promos-home]', footer: '.main-footer',
};

// The homepage preview: the real store homepage with the unsaved edits in it (built by the Worker), so it
// always matches the live site. Each update loads in a second, hidden frame and swaps in once it has
// drawn, at the same scroll position, so the preview doesn't flash while typing.
function LiveFrame({ width, height, scale, draft, featuredIds, focus, view }) {
  const [frames, setFrames] = useState([]); // [{ id, html, ready }]
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const refs = useRef({});
  const scrollY = useRef(0);
  const shown = useRef(null);
  const latestFocus = useRef(focus);
  latestFocus.current = focus;

  const edits = JSON.stringify({ announcement: draft.announcement, home: draft.home, footer: draft.footer, promos: draft.promos });
  const first = frames.length === 0;
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setBusy(true);
      getContentPreview(JSON.parse(edits), featuredIds)
        .then((html) => { if (!cancelled) { setError(''); setFrames((list) => [...list.filter((f) => f.ready), { id: Date.now(), html, ready: false }]); } })
        .catch((err) => { if (!cancelled) { setError(err.message); setBusy(false); } });
    }, first ? 0 : 700);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits, featuredIds]);

  // The preview reports its scroll position, so the next update opens at the same place.
  useEffect(() => {
    const onMessage = (e) => {
      if (shown.current && e.source === refs.current[shown.current]?.contentWindow && typeof e.data?.ptPreviewScroll === 'number') scrollY.current = e.data.ptPreviewScroll;
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const post = (id, message) => refs.current[id]?.contentWindow?.postMessage(message, '*');

  const onLoad = (id) => {
    const target = view === 'footer' ? LIVE_TARGETS.footer : null;
    const place = (instant = true) => (target ? post(id, { ptScrollTo: target, instant }) : post(id, { ptScrollY: scrollY.current }));
    place();
    // Sections fill in as products load, so the position is set again while the page settles.
    setTimeout(() => {
      place();
      // A newer update may have replaced this one while it loaded.
      if (!refs.current[id]?.isConnected) return;
      shown.current = id;
      setFrames((list) => list.filter((f) => f.id >= id).map((f) => (f.id === id ? { ...f, ready: true } : f)));
      setBusy(false);
    }, 250);
    [900, 2000].forEach((ms) => setTimeout(() => { if (shown.current === id && !latestFocus.current?.key) place(); }, ms));
  };

  useEffect(() => {
    const selector = LIVE_TARGETS[focus?.key];
    if (selector && shown.current) post(shown.current, { ptScrollTo: selector });
  }, [focus]);

  return (
    <>
      {frames.map((f) => (
        <iframe
          key={f.id}
          ref={(el) => { refs.current[f.id] = el; }}
          title="Store preview"
          sandbox="allow-scripts"
          srcDoc={f.html}
          onLoad={() => onLoad(f.id)}
          style={{ width, height: height / scale || '100%', transform: `translateX(-50%) scale(${scale})`, opacity: f.ready ? 1 : 0, zIndex: f.ready ? 1 : 2 }}
        />
      ))}
      {(busy || error) && <p className={`store-preview-status${error ? ' is-error' : ''}`} role="status">{error || (first ? 'Loading your store…' : 'Updating…')}</p>}
    </>
  );
}

// A frame with the admin's own copy of the store's styles, so the phone view gets the store's
// real phone layout. The sections are drawn into it from the unsaved edits, as you type.
function Frame({ width, height, scale, children, focus }) {
  const frame = useRef(null);
  const [body, setBody] = useState(null);

  useEffect(() => {
    const doc = frame.current.contentDocument;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
    doc.close();
    document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => doc.head.appendChild(node.cloneNode(true)));
    doc.body.style.margin = '0';
    setBody(doc.body);
  }, []);

  useEffect(() => {
    if (!body || !focus?.key) return;
    const target = body.querySelector(`[data-preview="${focus.key}"]`);
    // Scroll only inside the preview (scrollIntoView would also move the admin page itself).
    if (target) {
      const win = target.ownerDocument.defaultView;
      win.scrollTo({ top: target.getBoundingClientRect().top + win.scrollY - 12, behavior: 'smooth' });
    }
    // A short glow shows which part is being edited.
    if (target) {
      target.classList.remove('preview-flash');
      void target.offsetWidth;
      target.classList.add('preview-flash');
    }
  }, [focus, body]);

  return (
    <iframe
      ref={frame}
      title="Store preview"
      style={{ width, height: height / scale || '100%', transform: `translateX(-50%) scale(${scale})` }}
    >
      {body && createPortal(children, body)}
    </iframe>
  );
}

function Header({ draft }) {
  const items = draft.announcement.items.filter((m) => m.visible && m.text.trim());
  const row = [...items, ...items];
  return (
    <>
      {items.length > 0 && (
        <div className="announcement-bar" data-preview="top">
          <div className="marquee-viewport" aria-hidden="true">
            <div className="marquee">
              {[0, 1].map((k) => (
                <div className="marquee-track" key={k}>
                  {row.map((m, i) => {
                    const Icon = ANNOUNCEMENT_ICONS[(i % items.length) % ANNOUNCEMENT_ICONS.length];
                    return (
                      <span key={i} className="marquee-item">
                        <span className="marquee-chip"><Icon size={14} strokeWidth={2} /></span>
                        {m.text}
                        <span className="marquee-sep"><FlameIcon size={12} strokeWidth={2} /></span>
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <header className="main-header">
        <div className="primary-navigation">
          <span className="icon-button navigation-toggle"><MenuIcon /></span>
          <span className="nav-logo is-visible"><img src="/logo.webp" alt="" /></span>
          <nav className="main-menu" aria-label="Main">
            <ul className="main-menu-list">
              {['Shop', 'Shop All', 'Shipping & Returns', 'Contact Us', 'Blog'].map((l) => (
                <li key={l}><span className="main-menu-link"><span>{l}</span></span></li>
              ))}
            </ul>
          </nav>
          <div className="header-tools">
            <span className="tool-link desktop-only"><UserIcon size={18} /> Log in</span>
            <span className="icon-button"><SearchIcon /></span>
            <span className="icon-button cart-preview-trigger"><CartIcon /><span className="cart-preview-quantity">0</span></span>
          </div>
        </div>
      </header>
    </>
  );
}

function Footer({ draft }) {
  const f = draft.footer;
  return (
    <footer className="main-footer" data-preview="footer">
      <section className="footer-site-subscribe">
        <h2 className="footer-heading">{f.heading}</h2>
        <p className="footer-sub">{f.text}</p>
        <div className="subscription-form">
          <input className="form-input" placeholder="Your email address" readOnly />
          <span className="button button-primary">Subscribe</span>
        </div>
      </section>
      <section className="footer-branding">
        <span className="logo"><img src="/logo.webp" alt="" className="footer-logo-image" /></span>
        <address>{f.address}</address>
      </section>
      <nav className="footer-navigation">
        <ul className="footer-menu">
          <li className="footer-menu-header">Pages</li>
          <li>Shipping &amp; Returns</li><li>Contact Us</li><li>Blog</li><li>Sitemap</li>
        </ul>
        <ul className="footer-menu"><li className="footer-menu-header">Categories</li><li>Shop All</li></ul>
        <ul className="footer-menu"><li className="footer-menu-header">Account</li><li>Log in</li><li>Wishlist</li></ul>
      </nav>
      <div className="footer-bottom-row">
        <PaymentIcons />
        <span className="footer-copyright">&copy; {new Date().getFullYear()} {f.copyright}</span>
      </div>
    </footer>
  );
}

function Page({ draft, page }) {
  if (page === 'shipping') {
    return (
      <div className="container page page-narrow rte">
        <h1 className="page-heading">{draft.shipping.title}</h1>
        {draft.shipping.sections.map((s, i) => (
          <div key={i}>
            <p><strong>{s.heading}</strong></p>
            {s.body.split(/\n\s*\n/).filter((p) => p.trim()).map((p, n) => <p key={n}>{p}</p>)}
          </div>
        ))}
      </div>
    );
  }
  if (page === 'contact') {
    return (
      <div className="container page page-narrow">
        <h1 className="page-heading">{draft.contact.title}</h1>
        <p>{draft.contact.intro}</p>
        <div className="form contact-form">
          <div className="form-row">
            <label className="form-field"><span className="form-field-title">Full Name</span><input className="form-input" readOnly /></label>
            <label className="form-field"><span className="form-field-title">Email Address</span><input className="form-input" readOnly /></label>
          </div>
          <label className="form-field"><span className="form-field-title">Comments/Questions</span><textarea className="form-input" rows="4" readOnly /></label>
        </div>
      </div>
    );
  }
  if (page === 'blog') {
    return <div className="container page"><h1 className="page-heading">{draft.blog.title}</h1>{draft.blog.intro && <p>{draft.blog.intro}</p>}</div>;
  }
  return null;
}

// Shows unsaved edits the way the store will show them. Saved changes appear on the real store.
export default function ContentPreview({ title, draft, view, products, featuredIds, focus }) {
  const [device, setDevice] = useState('computer');
  const [box, setBox] = useState({ width: 0, height: 0 });
  const stage = useRef(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  const width = WIDTHS[device];
  const scale = box.width ? Math.min(1, box.width / width) : 1;

  return (
    <section className="store-preview" aria-label="Store preview">
      <header className="store-preview-head">
        <div><p>Preview of your edits</p><strong>{title}</strong></div>
        <div className="store-preview-tools">
          <div className="store-preview-devices" role="group" aria-label="Preview size">
            <button type="button" aria-pressed={device === 'computer'} onClick={() => setDevice('computer')}><MonitorIcon size={15} /> Computer</button>
            <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}><PhoneIcon size={15} /> Phone</button>
          </div>
        </div>
      </header>
      <div className="store-preview-stage" ref={stage}>
        {view === 'home' || view === 'footer' ? (
          <LiveFrame key={device} width={width} height={box.height} scale={scale} draft={draft} featuredIds={featuredIds} focus={focus} view={view} />
        ) : (
          <Frame key={device} width={width} height={box.height} scale={scale} focus={focus}>
            <div className="site-frame">
              <Header draft={draft} />
              <main className="main-content"><Page draft={draft} page={view} /></main>
              <Footer draft={draft} />
            </div>
          </Frame>
        )}
      </div>
    </section>
  );
}
