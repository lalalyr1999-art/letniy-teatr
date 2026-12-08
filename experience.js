(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(.22,1,.36,1)';
  const running = new Set();
  const registered = new WeakSet();
  const revealed = new WeakSet();
  let observer;
  let scanFrame = 0;

  const animate = (element, keyframes, options = {}) => {
    if (!element || motion.matches || typeof element.animate !== 'function') return null;
    const animation = element.animate(keyframes, { easing: ease, ...options });
    running.add(animation);
    animation.finished.catch(() => {}).finally(() => running.delete(animation));
    return animation;
  };

  const reveal = element => {
    if (!element.isConnected || revealed.has(element)) return;
    revealed.add(element);
    observer?.unobserve(element);
    const cards = element.parentElement
      ? [...element.parentElement.children].filter(item => item.matches?.('.tk,.card'))
      : [];
    const index = Math.max(0, cards.indexOf(element));
    animate(element, [
      { opacity: 0, transform: 'translateY(18px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 400, delay: Math.min(index * 42, 210), fill: 'backwards' });
  };

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        if (motion.matches) {
          revealed.add(entry.target);
          observer.unobserve(entry.target);
        } else reveal(entry.target);
      });
    }, { threshold: 0.02, rootMargin: '0px 0px -4% 0px' });
  }

  const selectors = [
    '.theatre-intro', '.recs-h', '#recs .card', '#full .sec-h', '#full .filters',
    '#grid .tk', '#moreBtn', '.seat-h', '.seat-plan', '.seat-view',
    '#legends .sec-h', '#legends .lg-foot', '.gate-photo',
    '.content > section', '.content > .news-list', '.content > .season',
    '.content > .partner-grid', '.content > .brand-panel', '.content > .prose',
    '.content > .legal', '.content > .org-layout'
  ];

  const register = element => {
    if (!element || registered.has(element) || revealed.has(element)) return;
    registered.add(element);
    if (motion.matches || !observer) {
      revealed.add(element);
      return;
    }
    if (getComputedStyle(element).transform !== 'none') {
      revealed.add(element);
      return;
    }
    observer.observe(element);
  };

  const scan = () => {
    scanFrame = 0;
    selectors.forEach(selector => document.querySelectorAll(selector).forEach(register));
  };
  const scheduleScan = () => {
    if (!scanFrame) scanFrame = requestAnimationFrame(scan);
  };

  scan();
  document.addEventListener('theatre:content-ready', scheduleScan);
  document.querySelectorAll('#grid,#recs').forEach(container => {
    new MutationObserver(scheduleScan).observe(container, { childList: true });
  });

  // Первый экран оживает только при непосредственном открытии. При переходах
  // между страницами его роль выполняет нативный View Transition.
  let internalArrival = false;
  try { internalArrival = new URL(document.referrer).origin === location.origin; } catch (_) {}
  if (!internalArrival) {
    requestAnimationFrame(() => {
      const heroItems = document.querySelectorAll([
        '.hero-design .hero-kicker', '.hero-design .hero-title', '.hero-design .hero-actions',
        'main > .hero .back', 'main > .hero .hand', 'main > .hero h1', 'main > .hero .lead'
      ].join(','));
      heroItems.forEach((element, index) => animate(element, [
        { opacity: 0, transform: 'translateY(16px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 460, delay: 50 + index * 55, fill: 'backwards' }));
      const media = document.querySelector('.hero-design .hero-media');
      animate(media, [{ opacity: 0.72 }, { opacity: 1 }], { duration: 620 });
    });
  }

  // Смена дневной и вечерней фотографии остаётся мгновенной по данным,
  // но получает короткий визуальный переход.
  document.addEventListener('click', event => {
    if (!event.target.closest('[data-photo]')) return;
    const image = document.getElementById('venuePhoto');
    requestAnimationFrame(() => animate(image, [
      { opacity: 0.58 }, { opacity: 1 }
    ], { duration: 260 }));
  });

  const progress = document.createElement('div');
  progress.className = 'xp-scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progress);
  let scrollFrame = 0;
  const updateProgress = () => {
    scrollFrame = 0;
    const root = document.scrollingElement;
    const distance = Math.max(1, root.scrollHeight - root.clientHeight);
    const value = Math.min(1, Math.max(0, root.scrollTop / distance));
    progress.style.transform = `scaleX(${value.toFixed(4)})`;
  };
  const requestProgress = () => {
    if (!scrollFrame && !motion.matches) scrollFrame = requestAnimationFrame(updateProgress);
  };
  addEventListener('scroll', requestProgress, { passive: true });
  addEventListener('resize', requestProgress, { passive: true });
  updateProgress();

  const applyMotionPreference = () => {
    progress.hidden = motion.matches;
    if (motion.matches) {
      running.forEach(animation => animation.cancel());
      running.clear();
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      scrollFrame = 0;
      document.querySelectorAll(selectors.join(',')).forEach(element => {
        revealed.add(element);
        observer?.unobserve(element);
      });
    } else {
      scheduleScan();
      requestProgress();
    }
  };
  motion.addEventListener('change', applyMotionPreference);
  applyMotionPreference();
  document.documentElement.dataset.experienceReady = 'true';
})();
