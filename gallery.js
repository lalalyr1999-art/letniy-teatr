(() => {
  const gallery = document.querySelector('.lg-gallery');
  const toggle = document.getElementById('lgOrbitToggle');
  if (!gallery || !toggle) return;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let cards = [];
  let enabled = false;
  let inView = true;
  let hovered = false;
  let focused = false;
  let manuallyPaused = false;
  let angle = -Math.PI / 2;
  let frame = 0;
  let previousTime = 0;
  let metrics = [];

  const syncButton = () => {
    toggle.textContent = manuallyPaused ? 'Запустить вращение' : 'Остановить вращение';
    toggle.setAttribute('aria-pressed', String(manuallyPaused));
  };

  const measure = () => {
    if (!enabled) return;
    const width = gallery.clientWidth;
    const height = gallery.clientHeight;
    metrics = cards.map(card => ({ width: card.offsetWidth, height: card.offsetHeight }));
    gallery.dataset.orbitWidth = String(width);
    gallery.dataset.orbitHeight = String(height);
  };

  const draw = () => {
    if (!enabled || !metrics.length) return;
    const width = gallery.clientWidth;
    const height = gallery.clientHeight;
    cards.forEach((card, index) => {
      const cardWidth = metrics[index].width;
      const cardHeight = metrics[index].height;
      const theta = angle + index * Math.PI * 2 / cards.length;
      const depth = (Math.sin(theta) + 1) / 2;
      const radiusX = Math.max(20, (width - cardWidth) / 2 - 18);
      const radiusY = Math.max(40, (height - cardHeight) / 2 - 24);
      const x = width / 2 + Math.cos(theta) * radiusX - cardWidth / 2;
      const y = height / 2 + Math.sin(theta) * radiusY - cardHeight / 2;
      const scale = 0.78 + depth * 0.22;
      const tilt = index % 2 ? 2 : -2;
      card.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${tilt}deg) scale(${scale.toFixed(3)})`;
      card.style.zIndex = String(10 + Math.round(depth * 10));
      card.style.opacity = String(0.82 + depth * 0.18);
    });
  };

  const canMove = () => enabled && inView && !hovered && !focused && !manuallyPaused && !document.hidden;
  const tick = time => {
    if (!canMove()) {
      frame = 0;
      previousTime = 0;
      return;
    }
    if (previousTime) angle += Math.min(time - previousTime, 50) / 32000 * Math.PI * 2;
    previousTime = time;
    draw();
    frame = requestAnimationFrame(tick);
  };
  const updatePlayback = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
    if (canMove()) frame = requestAnimationFrame(tick);
  };

  const applyMotionPreference = () => {
    enabled = !motion.matches && cards.length > 1;
    gallery.classList.toggle('is-orbiting', enabled);
    toggle.hidden = !enabled;
    if (!enabled) {
      cards.forEach(card => {
        card.style.removeProperty('transform');
        card.style.removeProperty('z-index');
        card.style.removeProperty('opacity');
      });
    } else {
      measure();
      draw();
    }
    updatePlayback();
  };

  const initialize = () => {
    cards = [...gallery.querySelectorAll('.lg-card')];
    if (!cards.length) return;
    syncButton();
    applyMotionPreference();
  };

  gallery.addEventListener('pointerenter', () => { hovered = true; updatePlayback(); });
  gallery.addEventListener('pointerleave', () => { hovered = false; updatePlayback(); });
  gallery.addEventListener('focusin', () => { focused = true; updatePlayback(); });
  gallery.addEventListener('focusout', event => {
    if (!gallery.contains(event.relatedTarget)) {
      focused = false;
      updatePlayback();
    }
  });
  toggle.addEventListener('click', () => {
    manuallyPaused = !manuallyPaused;
    syncButton();
    updatePlayback();
  });
  document.addEventListener('visibilitychange', updatePlayback);
  motion.addEventListener('change', applyMotionPreference);

  const resizeObserver = new ResizeObserver(() => { measure(); draw(); });
  resizeObserver.observe(gallery);
  const intersectionObserver = new IntersectionObserver(entries => {
    inView = entries[0]?.isIntersecting ?? true;
    updatePlayback();
  }, { rootMargin: '100px' });
  intersectionObserver.observe(gallery);

  document.addEventListener('theatre:content-ready', initialize, { once: true });
})();
