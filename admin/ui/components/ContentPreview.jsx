import { useEffect, useRef, useState } from 'react';
import { MonitorIcon, PhoneIcon } from '../Icons.jsx';
import { getContentPreview } from '../lib/adminApi.js';
import '../promos.css';

const WIDTHS = { computer: 1280, phone: 390 };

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

  const edits = JSON.stringify({ announcement: draft.announcement, home: draft.home, footer: draft.footer, promos: draft.promos, shipping: draft.shipping, contact: draft.contact, blog: draft.blog });
  const first = frames.length === 0;
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setBusy(true);
      getContentPreview(JSON.parse(edits), featuredIds, view)
        .then((html) => { if (!cancelled) { setError(''); setFrames((list) => [...list.filter((f) => f.ready), { id: Date.now(), html, ready: false }]); } })
        .catch((err) => { if (!cancelled) { setError(err.message); setBusy(false); } });
    }, first ? 0 : 700);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits, featuredIds, view]);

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
        <LiveFrame key={`${device}-${view}`} width={width} height={box.height} scale={scale} draft={draft} featuredIds={featuredIds} focus={focus} view={view} />
      </div>
    </section>
  );
}
