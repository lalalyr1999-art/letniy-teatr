(async () => {
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const weekdays = { 'пн': 'понедельник', 'вт': 'вторник', 'ср': 'среда', 'чт': 'четверг', 'пт': 'пятница', 'сб': 'суббота', 'вс': 'воскресенье' };
  const fullDay = value => weekdays[String(value || '').toLowerCase()] || value || '';
  const getJson = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json();
  };

  try {
    const [config, events, artists] = await Promise.all([
      getJson('site-config.json'),
      getJson('events2026.json'),
      getJson('artists.json')
    ]);

    const heroMedia = document.querySelector('.hero-media');
    if (heroMedia) {
      const hero = config.hero || {};
      if (hero.video) {
        heroMedia.innerHTML = `<video muted loop playsinline autoplay preload="metadata" poster="${esc(hero.poster || hero.image)}" aria-label="Летний театр в парке Маяковского"><source src="${esc(hero.video)}"></video>`;
      } else {
        heroMedia.innerHTML = `<picture><source media="(max-width:720px)" srcset="${esc(hero.mobileImage || hero.image)}"><img src="${esc(hero.image)}" alt="Летний театр под открытым небом: музыканты на сцене и зрители на скамейках" fetchpriority="high"></picture>`;
      }
    }

    if (config.intro?.show && config.intro.text) {
      const intro = document.createElement('section');
      intro.className = 'theatre-intro';
      intro.setAttribute('aria-label', 'Коротко о театре');
      intro.innerHTML = `<p>${esc(config.intro.text)}</p>`;
      document.querySelector('.gl-wrap')?.insertAdjacentElement('afterend', intro);
    }

    const gate = document.querySelector('.gate-photo picture');
    if (gate && config.gate) {
      gate.innerHTML = `<source media="(max-width:720px)" srcset="${esc(config.gate.mobileImage || config.gate.image)}"><img src="${esc(config.gate.image)}" alt="Боковой вид входа в Летний театр: кирпичная стена с надписью, белые ворота, красная крыша и деревья парка" loading="lazy" width="2560" height="1024">`;
    }

    const badgeHtml = event => (event.badges || []).map(badge => `<span class="badge ${esc(badge.type || 'fire')}">${badge.type === 'percent' ? `<b>${esc(badge.text)}</b>` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2c1 5-4 6-4 10 0 2 1 3 3 3 3 0 4-3 3-6 3 2 5 5 5 8a8 8 0 0 1-16 0c0-5 4-8 9-15z"/></svg>${esc(badge.text)}`}</span>`).join('');

    const recs = $('recs');
    if (recs) {
      recs.innerHTML = (config.featured || []).map(index => ({ event: events[index], index })).filter(item => item.event).map(({ event, index }) => `
        <article class="card">
          <a class="card-link" href="#full" data-event-details="${index}" aria-label="Подробнее: ${esc(event.t)}">
            <div class="ph"><img src="${esc(event.img)}" alt="Афиша: ${esc(event.t)}" loading="lazy"><span class="dt"><b>${esc(event.date.split(' ')[0])}</b><small>${esc(event.date.split(' ')[1] || '')}</small></span></div>
            <b>${esc(event.t)}</b>
            <span class="rec-meta">${esc(fullDay(event.wd))} · ${esc(event.time || 'время уточняется')}</span>
          </a>
          <button class="pill btn-red tk-buy" type="button" data-event="${index}">${esc(event.cta || 'Купить билет')}</button>
        </article>`).join('');
    }

    const monthFilters = $('fMonth');
    if (monthFilters) monthFilters.innerHTML = (config.months || []).map((month, index) => `<button class="chip${index ? '' : ' on'}" type="button" data-m="${esc(month.value)}" aria-pressed="${!index}">${esc(month.label)}</button>`).join('');
    const genreFilters = $('fGenre');
    if (genreFilters) genreFilters.innerHTML = (config.genres || []).map((genre, index) => `<button class="chip${index ? '' : ' on'}${genre.value === 'promo' ? ' promo' : ''}" type="button" data-g="${esc(genre.value)}" aria-pressed="${!index}">${genre.value === 'promo' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2c1 5-4 6-4 10 0 2 1 3 3 3 3 0 4-3 3-6 3 2 5 5 5 8a8 8 0 0 1-16 0c0-5 4-8 9-15z"/></svg>' : ''}${esc(genre.label)}</button>`).join('');

    const genreRules = {
      kids: /Сойер|Мультконцерт|волшебник|Алые паруса|ГИККОН/i,
      fest: /фестивал/i,
      theatre: /спектакл|мюзикл|театр|Провинциальные танцы|Сойера|Алые паруса/i
    };
    const matchesGenre = (event, genre) => {
      if (!genre) return true;
      if (genre === 'promo') return Array.isArray(event.badges) && event.badges.length > 0;
      if (genre === 'concert') return !genreRules.fest.test(event.t) && !genreRules.theatre.test(event.t) && !genreRules.kids.test(event.t);
      return genreRules[genre]?.test(event.t) || false;
    };

    let month = '';
    let genre = '';
    let limit = 8;
    const grid = $('grid');
    const more = $('moreBtn');
    const render = () => {
      if (!grid) return;
      const list = events.filter(event => (!month || event.date.includes(month)) && matchesGenre(event, genre));
      grid.innerHTML = list.slice(0, limit).map(event => {
        const index = events.indexOf(event);
        const [day, monthName] = event.date.split(' ');
        const badges = badgeHtml(event);
        return `<article class="tk">
          <a class="tk-main" href="#full" data-event-details="${index}" aria-label="Подробнее: ${esc(event.t)}">
            <div class="ph">${event.img ? `<img src="${esc(event.img)}" alt="Афиша: ${esc(event.t)}" loading="lazy">` : ''}<div class="dt"><b>${esc(day)}</b><small>${esc(monthName)}</small></div>${badges ? `<div class="badges">${badges}</div>` : ''}</div>
            <div class="bd"><b>${esc(event.t)}</b><p class="desc">${esc(event.text)}</p><span class="time"><span>${esc(fullDay(event.wd))} · ${esc(event.time || 'время уточняется')}</span>${event.age ? `<span class="age">${esc(event.age)}</span>` : ''}</span></div><div class="cut"></div>
          </a>
          <div class="ft"><button type="button" class="pill btn-red tk-buy" data-event="${index}">${esc(event.cta || 'Купить билет')}</button></div>
        </article>`;
      }).join('') || '<div class="empty">В этой подборке событий нет — выберите другой месяц или жанр</div>';
      if (more) more.hidden = list.length <= limit;
    };

    const bindFilters = (id, key, setter) => {
      $(id)?.addEventListener('click', event => {
        const button = event.target.closest('.chip');
        if (!button) return;
        button.parentElement.querySelectorAll('.chip').forEach(item => {
          const active = item === button;
          item.classList.toggle('on', active);
          item.setAttribute('aria-pressed', String(active));
        });
        setter(button.dataset[key] || '');
        limit = 8;
        render();
      });
    };
    bindFilters('fMonth', 'm', value => { month = value; });
    bindFilters('fGenre', 'g', value => { genre = value; });
    more?.addEventListener('click', () => { limit += 8; render(); });
    render();

    const gallery = document.querySelector('.lg-gallery');
    if (gallery) {
      gallery.innerHTML = artists.map(artist => `
        <a class="lg-card" href="${esc(artist.url)}">
          <div class="lg-card-inner">
            <span class="lg-photo"><img src="${esc(artist.photo)}" alt="Фотография: ${esc(artist.name)}" loading="lazy" decoding="async"></span>
            <b>${esc(artist.name)}</b><span class="lg-caption">${esc(artist.caption)}</span>
          </div>
        </a>`).join('');
      const cards = [...gallery.querySelectorAll('.lg-card')];
      const buttons = [...document.querySelectorAll('[data-gallery-scroll]')];
      let currentIndex = 0, animating = false, animTimer = null;
      const stride = () => cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : cards[0].offsetWidth;
      const maxLeft = () => Math.max(0, gallery.scrollWidth - gallery.clientWidth);
      const isCentered = () => getComputedStyle(cards[0]).scrollSnapAlign === 'center';
      const leftFor = index => {
        if (isCentered()) return Math.max(0, Math.min(maxLeft(), cards[0].offsetLeft + index * stride() - (gallery.clientWidth - cards[index].offsetWidth) / 2));
        return Math.max(0, Math.min(maxLeft(), index * stride()));
      };
      const nearestIndex = () => cards.reduce((best, _, index) => {
        const distance = Math.abs(leftFor(index) - gallery.scrollLeft);
        return distance < best.distance ? { index, distance } : best;
      }, { index: 0, distance: Infinity }).index;
      const syncButtons = () => {
        if (!animating) currentIndex = nearestIndex();
        const max = maxLeft();
        buttons.forEach(button => {
          const direction = Number(button.dataset.galleryScroll);
          button.disabled = direction < 0 ? gallery.scrollLeft <= 1 : gallery.scrollLeft >= max - 1;
        });
      };
      const goToCard = index => {
        currentIndex = Math.max(0, Math.min(cards.length - 1, index));
        animating = true;
        if (animTimer) clearTimeout(animTimer);
        animTimer = setTimeout(() => { animating = false; syncButtons(); }, 650);
        gallery.scrollTo({ left: leftFor(currentIndex), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        syncButtons();
      };
      buttons.forEach(button => button.addEventListener('click', () => goToCard(currentIndex + Number(button.dataset.galleryScroll))));
      gallery.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        goToCard(currentIndex + (event.key === 'ArrowLeft' ? -1 : 1));
      });
      gallery.addEventListener('scroll', syncButtons, { passive: true });
      gallery.addEventListener('scrollend', () => { animating = false; if (animTimer) clearTimeout(animTimer); syncButtons(); });
      addEventListener('resize', () => { animating = false; goToCard(currentIndex); });
      syncButtons();
    }

    if (location.hash) {
      const initialHash = location.hash;
      const alignInitialHash = () => {
        if (location.hash !== initialHash) return;
        const target = document.getElementById(decodeURIComponent(initialHash.slice(1)));
        target?.scrollIntoView({ block: 'start', behavior: 'instant' });
      };
      requestAnimationFrame(() => requestAnimationFrame(alignInitialHash));
      window.addEventListener('load', alignInitialHash, { once: true });
      document.fonts?.ready.then(alignInitialHash);
      setTimeout(alignInitialHash, 500);
    }

    document.dispatchEvent(new CustomEvent('theatre:content-ready'));
  } catch (error) {
    console.error('Не удалось загрузить содержимое сайта:', error);
    const grid = $('grid');
    if (grid) grid.innerHTML = '<div class="empty" role="alert">Не удалось загрузить афишу. Обновите страницу или откройте официальный сайт театра.</div>';
    const recs = $('recs');
    if (recs) recs.innerHTML = '<p role="alert">Не удалось загрузить избранные события.</p>';
  }
})();
