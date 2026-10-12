// Scroll-reveal, pointer tilt and the nav logo click. Progressive enhancement
// only: the page is fully visible until init() adds .js-ready, and
// reduced-motion users skip the animations.
let observer;
let tiltCleanups = [];
let logoCleanup;

function initLogo(reduce) {
    const brand = document.querySelector('.nav-brand');
    if (!brand) return;

    const onClick = (e) => {
        // The logo links home; we are already on the one page, so scroll to the top instead.
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        if (reduce) return;

        // Restart the animation even on a rapid second click.
        brand.classList.remove('logo-pop');
        void brand.getBoundingClientRect();
        brand.classList.add('logo-pop');
    };
    const onEnd = (e) => {
        if (e.target.classList?.contains('logo-mark')) brand.classList.remove('logo-pop');
    };

    brand.addEventListener('click', onClick);
    brand.addEventListener('animationend', onEnd);
    logoCleanup = () => {
        brand.removeEventListener('click', onClick);
        brand.removeEventListener('animationend', onEnd);
        brand.classList.remove('logo-pop');
    };
}

export function init() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    initLogo(reduce);
    if (reduce || !('IntersectionObserver' in window)) return;

    document.documentElement.classList.add('js-ready');

    observer = new IntersectionObserver((entries) => {
        for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add('is-in');
            observer.unobserve(e.target);
        }
    }, { threshold: 0.15, rootMargin: '0px 0px -5% 0px' });

    document.querySelectorAll('.reveal').forEach((el, i) => {
        el.style.setProperty('--d', `${(i % 4) * 70}ms`);
        observer.observe(el);
    });

    // Gentle 3D tilt on venture cards (fine pointers only).
    if (window.matchMedia('(pointer: fine)').matches) {
        document.querySelectorAll('.venture, .card').forEach((el) => {
            const move = (ev) => {
                const r = el.getBoundingClientRect();
                const x = (ev.clientX - r.left) / r.width - 0.5;
                const y = (ev.clientY - r.top) / r.height - 0.5;
                el.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`);
                el.style.setProperty('--ry', `${(x * 6).toFixed(2)}deg`);
            };
            const leave = () => {
                el.style.setProperty('--rx', '0deg');
                el.style.setProperty('--ry', '0deg');
            };
            el.addEventListener('pointermove', move);
            el.addEventListener('pointerleave', leave);
            tiltCleanups.push(() => {
                el.removeEventListener('pointermove', move);
                el.removeEventListener('pointerleave', leave);
            });
        });
    }
}

export function dispose() {
    observer?.disconnect();
    observer = undefined;
    tiltCleanups.forEach((fn) => fn());
    tiltCleanups = [];
    logoCleanup?.();
    logoCleanup = undefined;
    document.documentElement.classList.remove('js-ready');
}
