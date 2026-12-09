const modal = document.getElementById('mapModal');

if (modal) {
  const places = [
    { id: 'theatre', title: 'Летний театр', type: 'Главная точка', short: 'Т', x: 383, y: 527, text: 'Сцена под открытым небом в глубине парка Маяковского.', action: 'Показать схему зала' },
    { id: 'central', title: 'Центральный вход', type: 'Вход в парк', short: 'В', x: 246, y: 108, route: 'main', text: 'Прямо по центральной аллее до фонтана, затем поворот к театру.', action: 'Построить маршрут' },
    { id: 'fountain', title: 'Фонтан', type: 'Ориентир на аллее', short: 'Ф', x: 246, y: 430, route: 'main', text: 'Главный ориентир на пути от центрального входа к Летнему театру.', action: 'Маршрут через фонтан' },
    { id: 'clever', title: 'Clever Park · нижний', type: 'Вход и платная парковка', short: 'P', x: 61, y: 303, route: 'cleverLower', text: 'Пешеходный маршрут от нижнего входа Clever Park через фонтан.', action: 'Маршрут от Clever Park' },
    { id: 'shchorsa', title: 'Вход с ул. Щорса', type: 'Вход в парк', short: 'В', x: 138, y: 576, route: 'shchorsa', text: 'Путь к театру через центральную часть парка.', action: 'Маршрут от Щорса' },
    { id: 'bazovyy', title: 'Пер. Базового', type: 'Ближайшая парковка', short: 'P', x: 1040, y: 978, route: 'bazovyyEast', text: 'Ближайшая к театру бесплатная парковка — въезд с переулка Базового.', action: 'Маршрут от Базового' },
    { id: 'yalamova', title: 'Вход с ул. Яламова', type: 'Вход в парк', short: 'В', x: 1019, y: 528, route: 'yama', text: 'Восточный пешеходный маршрут к Летнему театру.', action: 'Маршрут от Яламова' }
  ];
  const routeNames = {
    main: 'Центральный вход', cleverUpper: 'Clever Park · верхний', cleverLower: 'Clever Park · нижний',
    shchorsa: 'Улица Щорса', bazovyyEast: 'Переулок Базового', bazovyySouth: 'Базовый · юго-восточный',
    bazovyyLower: 'Базовый · юго-западный', yama: 'Улица Яламова'
  };
  const pins = document.getElementById('mmPins');
  const list = document.getElementById('mmPlaceList');
  const action = document.getElementById('mmInfoAction');
  const pinNodes = new Map();
  const listNodes = new Map();
  let activePlace = 'theatre';
  let view = { s: 1, tx: 0, ty: 0 };

  function renderPins() {
    places.forEach(place => {
      const node = pinNodes.get(place.id);
      if (!node) return;
      node.style.left = `${place.x * view.s + view.tx}px`;
      node.style.top = `${place.y * view.s + view.ty}px`;
    });
  }

  function showPlace(id) {
    const place = places.find(item => item.id === id) || places[0];
    activePlace = place.id;
    document.getElementById('mmInfoType').textContent = place.type;
    document.getElementById('mmInfoTitle').textContent = place.title;
    document.getElementById('mmInfoText').textContent = place.text;
    action.textContent = place.action;
    pinNodes.forEach((node, key) => {
      const active = key === place.id;
      node.classList.toggle('active', active);
      node.setAttribute('aria-pressed', String(active));
    });
    listNodes.forEach((node, key) => {
      const active = key === place.id;
      node.classList.toggle('on', active);
      node.setAttribute('aria-pressed', String(active));
    });
  }

  places.forEach(place => {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = `mm-pin mm-pin-${place.short === 'P' ? 'parking' : place.id === 'theatre' ? 'theatre' : 'entry'}`;
    pin.dataset.place = place.id;
    pin.setAttribute('aria-label', `${place.title}. Показать информацию`);
    pin.setAttribute('aria-pressed', 'false');
    pin.innerHTML = `<span class="mm-pin-dot"><span>${place.short}</span></span><span class="mm-pin-label">${place.title}</span>`;
    pin.addEventListener('pointerdown', event => event.stopPropagation());
    pin.addEventListener('click', event => { event.stopPropagation(); showPlace(place.id); });
    pins.appendChild(pin);
    pinNodes.set(place.id, pin);

    const item = document.createElement('button');
    item.type = 'button';
    item.dataset.place = place.id;
    item.setAttribute('aria-pressed', 'false');
    item.innerHTML = `<span>${place.title}</span><small>${place.type}</small>`;
    item.addEventListener('click', () => showPlace(place.id));
    list.appendChild(item);
    listNodes.set(place.id, item);
  });

  action.addEventListener('click', () => {
    const place = places.find(item => item.id === activePlace) || places[0];
    if (place.route) {
      window.selectTheatreRoute?.(place.route);
      return;
    }
    modal.querySelector('.ctl .x')?.click();
    document.getElementById('seats')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  document.addEventListener('theatre-map-view', event => {
    view = event.detail;
    renderPins();
  });
  document.addEventListener('theatre-map-open', () => {
    showPlace(activePlace);
    renderPins();
  });
  document.addEventListener('theatre-route', event => {
    const key = event.detail;
    document.getElementById('mmRouteName').textContent = routeNames[key] || 'Маршрут к театру';
    const place = places.find(item => item.route === key && item.id !== 'fountain');
    if (place) showPlace(place.id);
  });

  showPlace(activePlace);
  window.__parkMap = {
    showPlace,
    get activePlace() { return activePlace; },
    get places() { return places.map(({ id, title, x, y }) => ({ id, title, x, y })); },
    get view() { return { ...view }; }
  };
}
