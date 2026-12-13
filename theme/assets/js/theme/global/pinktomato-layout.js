// Header, phone menu, search panel, back-to-top and active links for the Pink Tomato layout.
export default function pinkTomatoLayout() {
    const header = document.querySelector('[data-pt-header]');
    if (!header) return;

    const menu = header.querySelector('[data-pt-menu]');
    const backdrop = header.querySelector('[data-pt-backdrop]');
    const toggle = header.querySelector('[data-pt-menu-toggle]');
    const shop = header.querySelector('[data-pt-shop]');
    const shopButton = shop.querySelector('button');
    const search = header.querySelector('[data-pt-search]');
    const searchInput = search.querySelector('input');
    const searchToggle = header.querySelector('[data-pt-search-toggle]');
    const logo = header.querySelector('[data-pt-nav-logo]');
    const backToTop = document.querySelector('[data-pt-back-to-top]');
    const mobile = window.matchMedia('(max-width: 991px)');

    const setMenu = (open) => {
        menu.classList.toggle('is-open', open);
        backdrop.classList.toggle('is-open', open);
        document.body.classList.toggle('menu-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.querySelector('[data-pt-icon-open]').hidden = open;
        toggle.querySelector('[data-pt-icon-close]').hidden = !open;
    };
    const setShop = (open) => {
        shop.classList.toggle('is-open', open);
        shopButton.setAttribute('aria-expanded', String(open));
    };
    const setSearch = (open) => {
        search.classList.toggle('is-open', open);
        header.classList.toggle('is-searching', open);
        searchToggle.setAttribute('aria-expanded', String(open));
        search.querySelectorAll('input, button').forEach((el) => {
            el.tabIndex = open ? 0 : -1;
        });
        if (open) searchInput.focus();
    };

    toggle.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
    backdrop.addEventListener('click', () => setMenu(false));
    // Hover opens the Candles panel only on computers; on phones a tap would fire a fake hover
    // first and then the click, opening and closing it in one go.
    const hover = window.matchMedia('(hover: hover) and (pointer: fine)');
    shop.addEventListener('mouseenter', () => { if (hover.matches && !mobile.matches) setShop(true); });
    shop.addEventListener('mouseleave', () => { if (hover.matches && !mobile.matches) setShop(false); });
    shopButton.addEventListener('click', () => setShop(!shop.classList.contains('is-open')));
    searchToggle.addEventListener('click', () => setSearch(!search.classList.contains('is-open')));
    search.querySelector('[data-pt-search-close]').addEventListener('click', () => setSearch(false));
    document.querySelectorAll('[data-pt-open-search]').forEach((el) => {
        el.addEventListener('click', (event) => {
            event.preventDefault();
            window.scrollTo({ top: 0 });
            setSearch(true);
        });
    });
    // Tapping anywhere else closes the search pill when nothing has been typed.
    document.addEventListener('click', (event) => {
        if (!search.classList.contains('is-open') || searchInput.value.trim()) return;
        if (search.contains(event.target) || searchToggle.contains(event.target) || event.target.closest('[data-pt-open-search]')) return;
        setSearch(false);
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        setMenu(false);
        setSearch(false);
    });

    // The logo always sits on the left of the nav bar (the big centred logo block is no longer used).
    const candlePage = true;
    const showLogo = (scrolled) => {
        const visible = scrolled || mobile.matches || candlePage;
        logo.classList.toggle('is-visible', visible);
        logo.setAttribute('aria-hidden', String(!visible));
        logo.tabIndex = visible ? 0 : -1;
    };
    const onScroll = () => {
        const scrolled = window.scrollY > 40;
        header.classList.toggle('is-scrolled', scrolled);
        showLogo(scrolled);
        if (backToTop) {
            const show = window.scrollY > 700;
            backToTop.classList.toggle('is-visible', show);
            backToTop.tabIndex = show ? 0 : -1;
        }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    mobile.addEventListener('change', onScroll);

    if (backToTop) {
        backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    }

    // Show or hide a password, as on the React site's sign-in page.
    document.querySelectorAll('[data-pt-eye]').forEach((button) => {
        button.addEventListener('click', () => {
            const input = button.parentElement.querySelector('input');
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
            button.querySelector('use').setAttribute('href', show ? '#pt-eye-off' : '#pt-eye');
        });
    });

    // Store admins (see components/pinktomato/admin-check) get a link to the admin dashboard.
    if (window.ptIsAdmin && window.ptOpenAdmin) {
        Array.from(document.querySelectorAll('[data-pt-admin-link]')).forEach((el) => {
            const link = el.tagName === 'A' ? el : el.querySelector('a');
            link.href = 'https://pinktomato-admin.pinktomato-admin.workers.dev/';
            link.addEventListener('click', (event) => {
                event.preventDefault();
                link.style.opacity = '0.6';
                window.ptOpenAdmin().catch(() => {
                    link.style.opacity = '';
                    window.alert('The admin could not open. Please sign in again and try once more.');
                });
            });
            el.hidden = false;
        });
    }

    // After signing in, go to the homepage (BigCommerce goes to My account), unless the shopper
    // was sent to sign in from somewhere specific, such as checkout or the wishlist.
    const loginForm = document.querySelector('.login-form');
    if (loginForm) {
        // A failed sign-in comes back here, so start clean each time.
        try { sessionStorage.removeItem('pt-login-home'); } catch (err) { /* private mode */ }
    }
    // No return page, or the homepage as the return page: either way, go home after signing in.
    if (loginForm && (!/[?&]from=/.test(window.location.search) || /[?&]from=index\.php(&|$)/.test(window.location.search))) {
        loginForm.addEventListener('submit', () => {
            try { sessionStorage.setItem('pt-login-home', '1'); } catch (err) { /* private mode */ }
        });
    }
    try {
        if (sessionStorage.getItem('pt-login-home') && !loginForm) {
            sessionStorage.removeItem('pt-login-home');
            // BigCommerce lands on an account page (often Orders) after sign-in; send shoppers home instead.
            if (document.querySelector('.account-shell') || /^\/account\.php/.test(window.location.pathname)) {
                if (window.ptIsAdmin && window.ptOpenAdmin) {
                    window.ptOpenAdmin().catch(() => window.location.replace('/'));
                } else {
                    window.location.replace('/');
                }
                return;
            }
        }
    } catch (err) { /* private mode */ }

    // The footer's saved copyright line leaves the year for the page to fill in.
    document.querySelectorAll('[data-pt-year]').forEach((el) => {
        el.textContent = String(new Date().getFullYear());
    });

    // Shop All sort box reloads the page with BigCommerce's own sort.
    const sortSelect = document.querySelector('[data-pt-sort-select]');
    if (sortSelect) sortSelect.addEventListener('change', () => sortSelect.form.submit());

    // Menu items for product lines (Wickless, Car Diffusers, Reed Diffusers, Room Sprays) go to the
    // store's category of that name once it exists and is visible; until then they keep their
    // fallback link (a product page or the matching homepage section).
    const cats = header.querySelector('template[data-pt-categories]');
    if (cats) {
        const found = Array.from(cats.content.querySelectorAll('a'));
        header.querySelectorAll('[data-pt-match]').forEach((link) => {
            const word = link.dataset.ptMatch;
            const hit = found.find((a) => a.textContent.toLowerCase().indexOf(word) !== -1);
            if (hit) link.href = hit.getAttribute('href');
        });
    }

    // Links to homepage sections close the phone menu (the page scrolls there).
    menu.querySelectorAll('a[href^="/#"]').forEach((link) => {
        link.addEventListener('click', () => setMenu(false));
    });

    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    document.querySelectorAll('[data-pt-nav]').forEach((link) => {
        const url = new URL(link.href);
        if (url.hash) return; // section links never count as "this page"
        const target = url.pathname.replace(/\/+$/, '') || '/';
        if (target === path) link.classList.add('active');
    });
    const home = header.querySelector('[data-pt-nav-home]');
    if (home && path === '/') home.classList.add('active');
}
