import { useEffect, useRef, useState } from 'react';
import { DEFAULT_CONTENT } from '../lib/siteContent.js';
import { STORE_URL, getAdminProducts, getContent, saveContent } from '../lib/adminApi.js';
import ContentPreview from './ContentPreview.jsx';
import { ArrowRight, EyeIcon, EyeOffIcon, FileIcon, GridIcon, ImageIcon, LayersIcon, MegaphoneIcon, RefreshIcon, SaveIcon, TagIcon, UndoIcon } from '../Icons.jsx';
import { Cards, Messages, PolicySections, PreviewFocus, Section, Text } from './ContentFields.jsx';
import HomepageProducts from './HomepageProducts.jsx';
import HeroCandles from './HeroCandles.jsx';
import ProductManager from './ProductManager.jsx';
import CategoryManager from './CategoryManager.jsx';
import PromosEditor from './PromosEditor.jsx';
import { Filter, Loading, Problem } from './shared.jsx';

const CARDS = [
  { id: 'banners', label: 'Top of homepage', text: 'The message strip and the candle showcase (photos, scents, ingredients)', Icon: MegaphoneIcon },
  { id: 'promos', label: 'Promotions', text: 'Offers and discounts, shown on the homepage and on every product page', Icon: TagIcon },
  { id: 'homepage', label: 'Homepage sections', text: 'Below the showcase: the four quality facts and the featured candles', Icon: GridIcon },
  { id: 'pages', label: 'Other pages', text: 'Shipping & Returns, Contact Us, Blog and the bottom of every page', Icon: FileIcon },
  { id: 'categories', label: 'Categories', text: 'The groups in the Shop menu, like Candles or Wax Melts', Icon: LayersIcon },
  { id: 'products', label: 'Products', text: 'Add or edit candles: names, photos, sizes, prices and stock', Icon: TagIcon },
];
// These cards save each item on its own, straight to BigCommerce, so the page-wide Save and preview don't apply.
const SELF_SAVING = ['categories', 'products'];

const PAGES = [
  { value: 'shipping', label: 'Shipping & Returns', path: '/shipping-returns' },
  { value: 'contact', label: 'Contact Us', path: '/contact-us' },
  { value: 'blog', label: 'Blog', path: '/blog' },
  { value: 'footer', label: 'Footer', path: '/' },
];

const HERO_FIELDS = ['heroEyebrow', 'heroTitle', 'heroText', 'heroButton', 'heroSlides'];
const pick = (source, fields) => Object.fromEntries(fields.map((f) => [f, source[f]]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function HeroBanners({ draft, edit }) {
  const home = draft.home;
  return (
    <>
      <Section collapsible Icon={MegaphoneIcon} title="Message strip" previewKey="top" intro="Short messages that scroll along the very top of every page.">
        <Messages items={draft.announcement.items} onChange={(items) => edit('announcement', { items })} />
      </Section>
      <Section collapsible Icon={ImageIcon} title="Showcase wording" previewKey="hero" intro="The small label, button, tagline and short text around the candles.">
        <Text label="Small label (top left)" value={home.heroEyebrow} onChange={(heroEyebrow) => edit('home', { heroEyebrow }, 'heroEyebrow')} />
        <Text label="Tagline (right side)" value={home.heroTitle} onChange={(heroTitle) => edit('home', { heroTitle }, 'heroTitle')} />
        <Text label="Short text under the tagline (shown when a candle has no description)" rows={2} value={home.heroText} onChange={(heroText) => edit('home', { heroText }, 'heroText')} />
        <Text label="Button text (goes to Candles)" value={home.heroButton} onChange={(heroButton) => edit('home', { heroButton }, 'heroButton')} />
      </Section>
      <Section collapsible defaultOpen Icon={ImageIcon} title="Showcase candles" previewKey="hero" intro="1 to 7 candles, in order. Upload a photo and its background can be removed for you. Type scent notes (like Taro, Rose, Apple) and matching ingredients float around the candle.">
        <HeroCandles slides={home.heroSlides || []} onChange={(heroSlides) => edit('home', { heroSlides })} />
      </Section>
    </>
  );
}

// Everything under the showcase that the admin can change. The other homepage sections (collections,
// fragrance profiles, Beyond the Flame, purpose, our story, wholesale) are built into the theme.
function Homepage({ draft, edit, onProductsSaved }) {
  const home = draft.home;
  const text = (name) => (value) => edit('home', { [name]: value }, name);
  const toggle = (name) => () => edit('home', { [name]: !home[name] });
  return (
    <>
      <Section collapsible title="Quality facts" previewKey="values" intro="The four short facts under the showcase." shown={home.showValueProps} onToggle={toggle('showValueProps')}>
        <Cards label="Fact" items={home.valueProps} onChange={(valueProps) => edit('home', { valueProps }, 'valueProps')} />
      </Section>
      <Section collapsible title="Featured candles" previewKey="products" intro="The candles in the Featured section, in this order. Up to 8. With none chosen, the seven signature candles show.">
        <Text label="Small heading" value={home.productsEyebrow} onChange={text('productsEyebrow')} />
        <Text label="Heading" value={home.productsTitle} onChange={text('productsTitle')} hint="The last word is shown in italics." />
        <HomepageProducts onSaved={onProductsSaved} />
      </Section>
      <p className="content-hint">The other homepage sections (signature collections, fragrance profiles, Beyond the Flame, Handcrafted with purpose, Our story, Wholesale) are part of the store's design. Reviews appear by themselves once there are approved reviews, and Offers come from Promotions.</p>
    </>
  );
}

function PageEditor({ page, draft, edit }) {
  const text = (key, name) => (value) => edit(key, { [name]: value }, `${key}.${name}`);
  if (page === 'shipping') {
    return (
      <Section title="Shipping & Returns" intro='The words "Contact Us" link to your contact page automatically.'>
        <Text label="Page title" value={draft.shipping.title} onChange={text('shipping', 'title')} />
        <PolicySections sections={draft.shipping.sections} onChange={(sections) => edit('shipping', { sections }, 'shipping.sections')} />
      </Section>
    );
  }
  if (page === 'contact') {
    return (
      <Section title="Contact Us">
        <Text label="Page title" value={draft.contact.title} onChange={text('contact', 'title')} />
        <Text label="Intro" rows={3} value={draft.contact.intro} onChange={text('contact', 'intro')} />
      </Section>
    );
  }
  if (page === 'blog') {
    return (
      <Section title="Blog">
        <Text label="Page title" value={draft.blog.title} onChange={text('blog', 'title')} />
        <Text label="Intro" rows={3} value={draft.blog.intro} onChange={text('blog', 'intro')} />
      </Section>
    );
  }
  return (
    <Section title="Footer" previewKey="footer" intro="Shown at the bottom of every page. Scroll down in the preview to see it.">
      <Text label="Newsletter heading" value={draft.footer.heading} onChange={text('footer', 'heading')} />
      <Text label="Newsletter text" value={draft.footer.text} onChange={text('footer', 'text')} />
      <Text label="Address" value={draft.footer.address} onChange={text('footer', 'address')} />
      <Text label="Copyright name" value={draft.footer.copyright} onChange={text('footer', 'copyright')} hint="The year is added automatically." />
    </Section>
  );
}

function merge(saved) {
  const merged = {};
  for (const key of Object.keys(DEFAULT_CONTENT)) merged[key] = { ...DEFAULT_CONTENT[key], ...saved?.[key] };
  return merged;
}

export default function ContentTab({ setDirty, startCard }) {
  const [content, setContent] = useState(null);
  const [featuredIds, setFeaturedIds] = useState([]);
  const [products, setProducts] = useState(null);
  const [loadError, setLoadError] = useState('');

  const loadFeatured = () => getContent().then((saved) => setFeaturedIds(saved.featured?.ids || [])).catch(() => {});

  useEffect(() => {
    getContent()
      .then((saved) => {
        setContent(merge(saved));
        setFeaturedIds(saved.featured?.ids || []);
      })
      .catch((err) => setLoadError(err.message));
    // Products are only for the preview, so a failure here doesn't stop editing.
    getAdminProducts().then(setProducts).catch(() => setProducts([]));
  }, []);

  if (loadError) return <section className="content-tab"><Problem>{loadError}</Problem></section>;
  if (!content) return <section className="content-tab"><Loading /></section>;
  return <ContentEditor content={content} onSaved={setContent} setDirty={setDirty} products={products} featuredIds={featuredIds} onFeaturedSaved={loadFeatured} startCard={startCard} />;
}

function ContentEditor({ content, onSaved, setDirty, products, featuredIds, onFeaturedSaved, startCard }) {
  const [draft, setDraft] = useState(content);
  const [history, setHistory] = useState([]);
  const [card, setCard] = useState(CARDS.some((c) => c.id === startCard) ? startCard : 'banners');
  // Which part of the page the admin is editing, so the preview can scroll to it.
  const [focus, setFocus] = useState(null);
  const selfSaving = SELF_SAVING.includes(card);
  const [page, setPage] = useState('shipping');
  const [status, setStatus] = useState(null);
  const [showPreview, setShowPreview] = useState(() => window.matchMedia('(min-width: 1180px)').matches);
  const lastEdit = useRef({ field: null, time: 0 });

  const dirty = !same(draft, content);
  useEffect(() => {
    // Product and category editors report their own unsaved changes.
    if (!selfSaving) setDirty(dirty);
    return () => setDirty(false);
  }, [dirty, setDirty, selfSaving]);

  // Typing in one field counts as a single step for Undo.
  const edit = (key, patch, field = null) => {
    const now = Date.now();
    const { field: lastField, time } = lastEdit.current;
    if (!field || field !== lastField || now - time > 1000) setHistory((h) => [...h.slice(-49), draft]);
    lastEdit.current = { field, time: now };
    setStatus(null);
    setDraft((d) => ({ ...d, [key]: { ...d[key], ...patch } }));
  };

  const undo = () => {
    lastEdit.current = { field: null, time: 0 };
    setDraft(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setStatus(null);
  };

  const reset = () => {
    setDraft(content);
    setHistory([]);
    setStatus(null);
  };

  const restoreOriginal = () => {
    if (!window.confirm('Put the original wording and photos back for this section? Nothing changes on the site until you save.')) return;
    setHistory((h) => [...h.slice(-49), draft]);
    setStatus(null);
    setDraft((d) => {
      if (card === 'pages') return { ...d, [page]: DEFAULT_CONTENT[page] };
      if (card === 'promos') return { ...d, promos: DEFAULT_CONTENT.promos };
      if (card === 'homepage') return { ...d, home: { ...DEFAULT_CONTENT.home, ...pick(d.home, HERO_FIELDS) } };
      return { ...d, announcement: DEFAULT_CONTENT.announcement, home: { ...d.home, ...pick(DEFAULT_CONTENT.home, HERO_FIELDS) } };
    });
  };

  const save = async () => {
    setStatus({ type: 'pending' });
    try {
      const changed = Object.keys(draft).filter((k) => !same(draft[k], content[k]));
      await saveContent(changed.map((key) => ({ key, value: draft[key] })));
      onSaved(draft);
      setHistory([]);
      setStatus({ type: 'success', text: 'Saved. Your changes are on the store.' });
    } catch (err) {
      setStatus({ type: 'error', text: err.message });
    }
  };

  const pageInfo = PAGES.find((p) => p.value === page);
  const viewPath = card === 'pages' ? pageInfo.path : '/';

  return (
    <section className="content-tab">
      <header className="admin-panel-head content-head">
        <div>
          <h2>Content</h2>
          <p>
            {dirty ? "You have unsaved changes. Shoppers won't see them until you save."
              : 'Edit the wording and photos on your store. Shoppers see your changes once you save.'}
          </p>
        </div>
        {!selfSaving && <div className="content-actions">
          <button type="button" className="content-action" disabled={history.length === 0} onClick={undo}><UndoIcon size={15} /> Undo</button>
          <button type="button" className="content-action" disabled={!dirty} onClick={reset}><RefreshIcon size={15} /> Reset</button>
          <button type="button" className="content-action is-primary" disabled={!dirty || status?.type === 'pending'} onClick={save}><SaveIcon size={15} /> {status?.type === 'pending' ? 'Saving…' : 'Save changes'}</button>
          <button type="button" className="content-action" onClick={() => setShowPreview((s) => !s)}>
            {showPreview ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />} {showPreview ? 'Hide preview' : 'Show preview'}
          </button>
          <a className="content-action" href={STORE_URL + viewPath} target="_blank" rel="noreferrer">View on store <ArrowRight size={14} /></a>
        </div>}
      </header>

      {status?.text && <p className={`form-message ${status.type}`} role="status">{status.type === 'success' ? '✓ ' : ''}{status.text}</p>}
      {!selfSaving && dirty && (
        <div className="content-savebar" role="region" aria-label="Unsaved changes">
          <span><strong>You have unsaved changes.</strong> Shoppers won't see them until you save.</span>
          <button type="button" className="link-button" onClick={reset}>Undo all</button>
          <button type="button" className="button button-primary" disabled={status?.type === 'pending'} onClick={save}>{status?.type === 'pending' ? 'Saving…' : 'Save changes'}</button>
        </div>
      )}

      <div className="content-cards-nav">
        {CARDS.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={card === c.id}
            onClick={() => {
              if (card === c.id) return;
              if (dirty && !selfSaving && SELF_SAVING.includes(c.id) && !window.confirm('You have unsaved wording changes. Leave them unsaved for now? They stay here until you come back and save.')) return;
              setCard(c.id);
            }}
          >
            <c.Icon size={18} />
            <span><strong>{c.label}</strong><small>{c.text}</small></span>
          </button>
        ))}
      </div>

      {selfSaving ? (
        <div className="content-editor content-editor-wide">
          {card === 'categories' && <CategoryManager />}
          {card === 'products' && <ProductManager setDirty={setDirty} />}
        </div>
      ) : (
      <div className={`content-split ${showPreview ? 'has-preview' : ''}`}>
        <PreviewFocus.Provider value={(key) => setFocus({ key, at: Date.now() })}>
        <div className="content-editor">
          {card === 'pages' && <Filter label="Choose a page" options={PAGES} value={page} onChange={setPage} />}
          {card === 'banners' && <HeroBanners draft={draft} edit={edit} />}
          {card === 'homepage' && <Homepage draft={draft} edit={edit} onProductsSaved={onFeaturedSaved} />}
          {card === 'promos' && <PromosEditor draft={draft} edit={edit} />}
          {card === 'pages' && <PageEditor page={page} draft={draft} edit={edit} />}
          <button type="button" className="link-button content-restore" onClick={restoreOriginal}>Restore original wording</button>
        </div>
        </PreviewFocus.Provider>
        {showPreview && (
          <ContentPreview
            title={card === 'pages' ? pageInfo.label : 'Homepage'}
            view={card === 'pages' ? page : 'home'}
            draft={draft}
            products={products}
            featuredIds={featuredIds}
            focus={focus}
          />
        )}
      </div>
      )}
    </section>
  );
}
