// Интерактивная оригинальная схема + приблизительный 3D-зал по фотографиям театра.
// Координаты всех 1 305 мест берутся из seating-plan.svg, а не из демонстрационной сетки.
import * as THREE from './vendor/three.module.min.js';

const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const plan = $('seatPlan');
const dialog = $('seatDialog');
const box = $('seatView');
const params = new URLSearchParams(location.search);
const captureMode = params.get('capture') === '1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
window.__CAPTURE_MODE__ = captureMode;
window.__SCENE_READY__ = false;
window.__SCENE_ERROR__ = '';
let seed = 20261207;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const seats = [];
let curSeat = null;
let sceneApi = null;
let opener = null;
const planPanel = document.querySelector('.seat-plan');
const seatById = new Map();
let activeHit = null;
let planHover = false;
function syncPlanActivity() {
  sceneApi?.setPlanActive(planHover || Boolean(dialog?.open) || Boolean(planPanel?.querySelector(':focus-visible')));
}
planPanel?.addEventListener('pointerenter', () => { planHover = true; syncPlanActivity(); });
planPanel?.addEventListener('pointerleave', () => { planHover = false; syncPlanActivity(); });
planPanel?.addEventListener('focusin', syncPlanActivity);
planPanel?.addEventListener('focusout', () => requestAnimationFrame(syncPlanActivity));

function prepareSvg(svg) {
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('viewBox', '340 190 1580 1040');
  svg.classList.add('theatre-plan');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Интерактивная схема зала. Выберите место мышью или клавишей Enter.');
  svg.querySelectorAll('script').forEach(node => node.remove());
  // Сотни SVG-фильтров замедляли каждый hover. Небольшие фасеточные грани уже есть в самих символах мест.
  svg.querySelectorAll('#bench > rect:first-child, #chair > rect:first-child').forEach(node => node.removeAttribute('filter'));
  svg.querySelectorAll('#bench > path, #chair > path').forEach(node => node.remove());
  const colors = { 'stationary-benches': '#D85F50', 'stationary-chairs': '#467E9F', 'mobile-chairs': '#B39661', 'limited-visibility': '#344954' };
  Object.entries(colors).forEach(([id, color]) => {
    const group = svg.querySelector(`#${id}`);
    group?.setAttribute('color', color);
    group?.classList.add(`zone-${id}`);
  });
  svg.querySelectorAll(':scope > text').forEach(node => node.setAttribute('x', '390'));

  const decor = svgEl('g', { id: 'plan-decor', 'pointer-events': 'none', 'aria-hidden': 'true' }, svg);
  [
    { d: 'M520 770 Q1120 850 1800 770 L1755 275 Q1160 195 565 280 Z', fill: '#D85F50', opacity: '.09' },
    { d: 'M690 756 Q1145 840 1620 756 L1585 955 Q1150 1015 715 950 Z', fill: '#467E9F', opacity: '.10' },
    { d: 'M825 950 Q1180 1005 1550 950 L1535 1080 Q1180 1120 840 1075 Z', fill: '#B39661', opacity: '.12' }
  ].forEach(zone => svgEl('path', { ...zone }, decor));
  [390, 510, 630, 750].forEach((rx, index) => {
    const ry = [185, 275, 365, 455][index];
    svgEl('path', { d: `M${1090 - rx} 1165 A${rx} ${ry} 0 0 1 ${1090 + rx} 1165`, fill: 'none', stroke: '#7293AA', 'stroke-width': '2', 'stroke-dasharray': '5 12', opacity: '.20' }, decor);
  });
  [[565, 280], [780, 230], [1400, 230], [1755, 275]].forEach(([x, y]) => svgEl('path', { d: `M1090 1165 L${x} ${y}`, fill: 'none', stroke: '#7293AA', 'stroke-width': '2', opacity: '.09' }, decor));
  [
    { x: 370, y: 325, w: 235, label: 'АМФИТЕАТР', color: '#C9574C' },
    { x: 390, y: 815, w: 180, label: 'ПАРТЕР', color: '#467E9F' },
    { x: 370, y: 990, w: 310, label: 'МОБИЛЬНЫЙ ПАРТЕР', color: '#927847' }
  ].forEach(zone => {
    const group = svgEl('g', { transform: `translate(${zone.x} ${zone.y})` }, decor);
    svgEl('rect', { width: zone.w, height: 48, rx: 24, fill: '#FFFFFF', opacity: '.82', stroke: zone.color, 'stroke-width': '1.5' }, group);
    svgEl('circle', { cx: 23, cy: 24, r: 6, fill: zone.color }, group);
    const text = svgEl('text', { x: 40, y: 33, fill: zone.color, 'font-family': 'Oswald,Arial,sans-serif', 'font-size': '22', 'font-weight': '600', 'letter-spacing': '1.2' }, group);
    text.textContent = zone.label;
  });
  svg.insertBefore(decor, svg.querySelector('#row-labels'));
  return svg;
}

async function loadPlan() {
  const response = await fetch('img/seating-plan.svg');
  if (!response.ok) throw new Error(`Схема зала: HTTP ${response.status}`);
  const text = await response.text();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.nodeName.toLowerCase() !== 'svg') throw new Error('Некорректная SVG-схема');
  const svg = prepareSvg(document.importNode(doc.documentElement, true));
  plan.replaceChildren(svg);
  const tip = document.createElement('div');
  tip.id = 'seatTooltip';
  tip.className = 'seat-tooltip';
  tip.hidden = true;
  plan.appendChild(tip);
  return svg;
}

document.querySelectorAll('[data-seat-zone]').forEach(button => button.addEventListener('click', () => {
  const zone = button.dataset.seatZone;
  plan.dataset.zoneFilter = zone;
  if (dialog) dialog.dataset.zoneFilter = zone;
  document.querySelectorAll('[data-seat-zone]').forEach(item => {
    const active = item === button;
    item.classList.toggle('is-active', active);
    item.setAttribute('aria-pressed', String(active));
  });
}));

function groupSeats(svg, id, type, limited = false, service = false) {
  const group = svg.querySelector(`#${id}`);
  if (!group) throw new Error(`На схеме нет группы ${id}`);
  return [...group.querySelectorAll('use')].map((node, index) => {
    const tr = node.getAttribute('transform') || '';
    const match = tr.match(/translate\(\s*([\d.-]+)[ ,]+([\d.-]+)\s*\)(?:\s*rotate\(\s*([\d.-]+)\s*\))?/);
    if (!match) throw new Error(`Не удалось прочитать место ${id}:${index}`);
    return {
      id: `${id}-${index}`, type, limited, service,
      sx: Number(match[1]), sy: Number(match[2]), angle: Number(match[3] || 0),
      row: 0, num: 0, index: seats.length
    };
  });
}

// Ряды — глубинные линии оригинальной веерной схемы. Кластеризация нужна потому,
// что координаты одного ряда на дуге имеют разную SVG-высоту.
function assignRows(items, firstRow, count) {
  const metric = s => Math.hypot((s.sx - 1150) * .8, 1165 - s.sy);
  const sorted = [...items].sort((a, b) => metric(a) - metric(b));
  let centers = Array.from({ length: count }, (_, i) => metric(sorted[Math.round((i + .5) * (sorted.length - 1) / count)]));
  let groups = [];
  for (let pass = 0; pass < 100; pass++) {
    groups = centers.map(() => []);
    sorted.forEach(s => {
      const d = metric(s);
      let nearest = 0;
      for (let j = 1; j < centers.length; j++) if (Math.abs(d - centers[j]) < Math.abs(d - centers[nearest])) nearest = j;
      groups[nearest].push(s);
    });
    const next = groups.map((g, i) => g.length ? g.reduce((sum, s) => sum + metric(s), 0) / g.length : centers[i]);
    if (next.every((v, i) => Math.abs(v - centers[i]) < .001)) break;
    centers = next;
  }
  groups.forEach((group, i) => group.forEach(s => { s.row = firstRow + i; s.rowSize = group.length; }));
}

function buildSeatData(svg) {
  seats.push(
    ...groupSeats(svg, 'stationary-benches', 'bench'),
    ...groupSeats(svg, 'limited-visibility', 'bench', true),
    ...groupSeats(svg, 'stationary-chairs', 'chair'),
    ...groupSeats(svg, 'mobile-chairs', 'mobile'),
    ...groupSeats(svg, 'service-chairs', 'service', false, true)
  );
  if (seats.length !== 689) throw new Error(`Ожидалось 689 объектов рассадки, получено ${seats.length}`);
  const red = seats.filter(s => s.type === 'bench');
  assignRows(red, 14, 19);
  assignRows(seats.filter(s => s.type === 'chair'), 6, 8);
  assignRows(seats.filter(s => s.type === 'mobile'), 1, 5);
  seats.filter(s => s.service).forEach((s, i) => { s.row = 0; s.num = i + 1; });
  for (let row = 1; row <= 32; row++) {
    seats.filter(s => !s.service && s.row === row).sort((a, b) => a.sx - b.sx).forEach((s, i) => { s.num = i + 1; });
  }
  seats.forEach(s => {
    s.sec = s.sx < 1000 ? 'ЛЕВАЯ' : s.sx > 1300 ? 'ПРАВАЯ' : 'ЦЕНТР';
    s.zone = s.service ? 'СЛУЖЕБНАЯ ЗОНА' : s.limited ? 'ОГРАНИЧЕННАЯ ВИДИМОСТЬ' : s.type === 'mobile' ? 'МОБИЛЬНЫЙ ПАРТЕР' : s.type === 'chair' ? 'ЦЕНТРАЛЬНЫЙ ПАРТЕР' : s.row >= 21 ? 'АМФИТЕАТР' : 'ПАРТЕР';
    s.x = (s.sx - 1150) / 27;
    s.z = (1165 - s.sy) / 27 + 4;
    s.y = .12;
  });
  svg.querySelector('#row-labels')?.remove();
  const labels = svgEl('g', { id: 'row-labels', fill: '#486273', 'font-family': 'Oswald,Arial,sans-serif', 'font-size': '18', 'font-weight': '600', 'text-anchor': 'middle', 'pointer-events': 'none' }, svg);
  for (let row = 6; row <= 32; row++) {
    const list = seats.filter(s => !s.service && s.row === row).sort((a, b) => a.sx - b.sx);
    if (!list.length) continue;
    const left = list[0], right = list[list.length - 1];
    [[left.sx - 32, left.sy + 6], [right.sx + 32, right.sy + 6]].forEach(([x, y]) => {
      const text = svgEl('text', { x, y }, labels); text.textContent = row;
    });
  }
  svg.insertBefore(labels, svg.querySelector('#stationary-benches'));
}

const svgEl = (tag, attrs, parent) => {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  parent.appendChild(node);
  return node;
};
let marker, hover, sight;

function seatLabel(s) {
  if (s.service) return `Служебное место ${s.num}, выбор недоступен`;
  return `${s.zone.toLowerCase()}, ряд ${s.row}, место ${s.num}${s.limited ? ', ограниченная видимость' : ''}`;
}
function rotatedPoint(s, offset) {
  const a = s.angle * Math.PI / 180;
  return [s.sx + offset * Math.cos(a), s.sy + offset * Math.sin(a)];
}
function showTip(s) {
  const tip = $('seatTooltip');
  if (!tip) return;
  tip.textContent = s.service ? `Служебное место ${s.num}` : `Ряд ${s.row} · место ${s.num}${s.limited ? ' · ограниченная видимость' : ''}`;
  tip.style.left = `${(s.sx - 340) / 1580 * 100}%`;
  tip.style.top = `${(s.sy - 190) / 1040 * 100}%`;
  tip.hidden = false;
  hover.setAttribute('transform', `translate(${s.sx} ${s.sy})`);
  hover.setAttribute('opacity', '1');
}
function hideTip() {
  const tip = $('seatTooltip');
  if (tip) tip.hidden = true;
  hover?.setAttribute('opacity', '0');
}
function buildInteraction(svg) {
  const layer = svgEl('g', { class: 'seat-interaction' }, svg);
  sight = svgEl('path', { class: 'seat-sight', d: '', 'pointer-events': 'none' }, layer);
  const physical = seats.splice(0, seats.length);
  physical.forEach(s => {
    const offsets = s.type === 'bench' ? [-14, 0, 14] : [0];
    // Каждое место трёхместной скамейки получает собственную hit-зону.
    offsets.forEach((offset, part) => {
      const [x, y] = rotatedPoint(s, offset);
      const item = offsets.length === 1 ? s : { ...s, id: `${s.id}-${part + 1}`, sx: x, sy: y, x: (x - 1150) / 27, z: (1165 - y) / 27 + 4 };
      item.y = .12;
      seats.push(item);
    });
  });
  seats.forEach((s, i) => { s.index = i; seatById.set(s.id, s); });
  for (let row = 1; row <= 32; row++) {
    seats.filter(s => !s.service && s.row === row).sort((a, b) => a.sx - b.sx).forEach((s, i) => { s.num = i + 1; });
  }
  const selectable = seats.filter(s => !s.service);
  if (selectable.length !== 1301 || seats.filter(s => s.service).length !== 4) throw new Error('Ошибка разделения мест на схеме');
  seats.forEach(s => {
    const hit = svgEl('rect', {
      class: s.service ? 'seat-hit service' : 'seat-hit', x: s.type === 'bench' ? -7 : -10, y: -13,
      width: s.type === 'bench' ? 14 : 20, height: 26, rx: 4,
      transform: `translate(${s.sx} ${s.sy}) rotate(${s.angle})`,
      'data-seat': s.id, role: s.service ? 'img' : 'button', tabindex: s.service ? '-1' : '0',
      'aria-label': seatLabel(s), 'aria-pressed': 'false'
    }, layer);
    hit.addEventListener('pointerenter', () => showTip(s));
    hit.addEventListener('focus', () => showTip(s));
    hit.addEventListener('pointerleave', hideTip);
    hit.addEventListener('blur', hideTip);
    if (!s.service) {
      hit.addEventListener('click', () => pick(s.id));
      hit.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(s.id); }
      });
    }
  });
  marker = svgEl('g', { class: 'seat-marker', 'pointer-events': 'none' }, layer);
  svgEl('circle', { r: 15, class: 'seat-marker-ring' }, marker);
  svgEl('circle', { r: 6, class: 'seat-marker-dot' }, marker);
  hover = svgEl('circle', { r: 12, class: 'seat-hover', opacity: 0, 'pointer-events': 'none' }, layer);
}

const info = { sec: $('sInfoSec'), row: $('sInfoRow'), num: $('sInfoNum'), dist: $('sInfoDist'), view: $('sInfoView'), zone: $('sInfoZone'), buy: $('sInfoBuy'), state: $('sInfoState') };
function pick(id, instant = false) {
  const s = seatById.get(id);
  if (!s || s.service) return;
  curSeat = s;
  activeHit?.setAttribute('aria-pressed', 'false');
  activeHit = plan.querySelector(`[data-seat="${s.id}"]`);
  activeHit?.setAttribute('aria-pressed', 'true');
  marker.setAttribute('transform', `translate(${s.sx} ${s.sy})`);
  sight.setAttribute('d', `M${s.sx} ${s.sy} L1090 1165 Z`);
  info.sec.textContent = s.sec;
  info.row.textContent = s.row;
  info.num.textContent = s.num;
  info.dist.textContent = `≈ ${Math.max(2, Math.round(Math.hypot(s.x, s.z - 2)))} м`;
  info.zone.textContent = s.zone;
  info.state.textContent = 'место выбрано';
  const angle = Math.abs(Math.atan2(s.x, Math.max(1, s.z - 2))) * 180 / Math.PI;
  info.view.textContent = `${s.limited ? 'Ограниченная видимость · ' : angle < 12 ? 'Прямой вид на сцену' : angle < 30 ? 'Вид немного сбоку' : 'Вид сбоку, под углом'}`;
  document.querySelectorAll('.seat-q button').forEach(button => button.classList.remove('on'));
  sceneApi?.aimAt(s, instant || reducedMotion || captureMode);
  syncDialogSeat(s);
  if (!instant && innerWidth <= 720 && sceneApi && !dialog?.open) box.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
}
function quickSeat(row, mode, instant = false) {
  const list = seats.filter(s => !s.service && s.row === row);
  if (!list.length) return;
  const sorted = [...list].sort((a, b) => Math.abs(a.sx - 1150) - Math.abs(b.sx - 1150));
  pick((mode === 'side' ? [...list].sort((a, b) => Math.abs(b.sx - 1150) - Math.abs(a.sx - 1150)) : sorted)[0].id, instant);
}
document.querySelectorAll('.seat-q button').forEach(button => button.addEventListener('click', () => {
  const q = button.dataset.q;
  if (q === 'stage' || q === 'overview') {
    document.querySelectorAll('.seat-q button').forEach(item => item.classList.remove('on'));
    if (q === 'stage') sceneApi?.stageView(); else sceneApi?.overview();
    button.classList.add('on');
    return;
  }
  quickSeat(q === 'front' ? 1 : q === 'center' ? 10 : q === 'side' ? 16 : 32, q);
  button.classList.add('on');
}));

// Полноэкранная схема — не картинка, а вторая интерактивная копия с общим выбором места.
let dialogSvg = null;
let dialogScale = 1;
const dialogTarget = () => dialog?.querySelector('.seat-dialog-plan');

function syncDialogSeat(s) {
  if (!dialog?.open || !dialogSvg || !s) return;
  dialogSvg.querySelectorAll('[data-seat][aria-pressed="true"]').forEach(node => node.setAttribute('aria-pressed', 'false'));
  dialogSvg.querySelector(`[data-seat="${s.id}"]`)?.setAttribute('aria-pressed', 'true');
  dialogSvg.querySelector('.seat-marker')?.setAttribute('transform', `translate(${s.sx} ${s.sy})`);
  dialogSvg.querySelector('.seat-sight')?.setAttribute('d', `M${s.sx} ${s.sy} L1090 1165 Z`);
  const selection = $('seatDialogSelection');
  if (selection) selection.textContent = `${s.zone.toLowerCase()} · ряд ${s.row} · место ${s.num} · ≈ ${Math.max(2, Math.round(Math.hypot(s.x, s.z - 2)))} м до сцены`;
}

function namespaceDialogSvg(svg) {
  const ids = new Map();
  svg.querySelectorAll('[id]').forEach(node => {
    const old = node.id;
    const next = `seat-dialog-${old}`;
    ids.set(old, next);
    node.id = next;
  });
  svg.querySelectorAll('*').forEach(node => {
    [...node.attributes].forEach(attr => {
      let value = attr.value;
      ids.forEach((next, old) => {
        value = value.replaceAll(`url(#${old})`, `url(#${next})`);
        if ((attr.name === 'href' || attr.name === 'xlink:href') && value === `#${old}`) value = `#${next}`;
      });
      if (value !== attr.value) node.setAttribute(attr.name, value);
    });
  });
  svg.removeAttribute('aria-labelledby');
}

function applyDialogZoom(preserve = true) {
  const target = dialogTarget();
  if (!target || !dialogSvg) return;
  const x = target.scrollWidth ? (target.scrollLeft + target.clientWidth / 2) / target.scrollWidth : .5;
  const y = target.scrollHeight ? (target.scrollTop + target.clientHeight / 2) / target.scrollHeight : .5;
  dialogSvg.style.width = `${dialogScale * 100}%`;
  dialogSvg.style.height = dialogScale === 1 ? '100%' : 'auto';
  dialogSvg.style.minWidth = '0';
  dialogSvg.style.maxWidth = dialogScale === 1 ? '100%' : 'none';
  dialogSvg.style.maxHeight = dialogScale === 1 ? '100%' : 'none';
  target.style.overflow = dialogScale === 1 ? 'hidden' : 'auto';
  if (dialogScale === 1) { target.scrollLeft = 0; target.scrollTop = 0; }
  $('seatZoomValue').textContent = `${Math.round(dialogScale * 100)}%`;
  dialog.querySelector('[data-seat-zoom="out"]').disabled = dialogScale <= .75;
  dialog.querySelector('[data-seat-zoom="in"]').disabled = dialogScale >= 2.5;
  if (preserve) requestAnimationFrame(() => {
    target.scrollLeft = x * target.scrollWidth - target.clientWidth / 2;
    target.scrollTop = y * target.scrollHeight - target.clientHeight / 2;
  });
}

function centerDialogSeat() {
  const target = dialogTarget();
  if (!target || !dialogSvg || !curSeat) return;
  const hit = dialogSvg.querySelector(`[data-seat="${curSeat.id}"]`);
  if (!hit) return;
  const rect = hit.getBoundingClientRect();
  const view = target.getBoundingClientRect();
  target.scrollLeft += rect.left + rect.width / 2 - view.left - view.width / 2;
  target.scrollTop += rect.top + rect.height / 2 - view.top - view.height / 2;
}

$('seatZoom')?.addEventListener('click', () => {
  if (!dialog || !plan.firstElementChild) return;
  opener = $('seatZoom');
  sceneApi?.setPlanActive(true);
  const target = dialogTarget();
  target.textContent = '';
  dialogSvg = plan.firstElementChild.cloneNode(true);
  namespaceDialogSvg(dialogSvg);
  dialogSvg.setAttribute('role', 'group');
  dialogSvg.setAttribute('aria-label', 'Увеличенная схема. Нажмите на место или используйте Enter.');
  const hoverNode = dialogSvg.querySelector('.seat-hover');
  dialogSvg.querySelectorAll('.seat-hit:not(.service)').forEach(hit => {
    const seat = seatById.get(hit.dataset.seat);
    const show = () => {
      if (!seat || !hoverNode) return;
      hoverNode.setAttribute('transform', `translate(${seat.sx} ${seat.sy})`);
      hoverNode.setAttribute('opacity', '1');
    };
    const hide = () => hoverNode?.setAttribute('opacity', '0');
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('focus', show);
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('blur', hide);
    hit.addEventListener('click', () => pick(hit.dataset.seat));
    hit.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(hit.dataset.seat); }
    });
  });
  target.appendChild(dialogSvg);
  dialogScale = 1;
  applyDialogZoom(false);
  dialog.showModal();
  syncPlanActivity();
  syncDialogSeat(curSeat);
  dialog.querySelector('.seat-dialog-close')?.focus({ preventScroll: true });
  requestAnimationFrame(centerDialogSeat);
});

dialog?.querySelector('.seat-dialog-tools')?.addEventListener('click', event => {
  const button = event.target.closest('[data-seat-zoom]');
  if (!button) return;
  const action = button.dataset.seatZoom;
  dialogScale = action === 'reset' ? 1 : clamp(dialogScale * (action === 'in' ? 1.25 : 1 / 1.25), .75, 2.5);
  applyDialogZoom();
  if (action === 'reset') requestAnimationFrame(centerDialogSeat);
});

const closeDialog = () => { if (dialog?.open) dialog.close(); };
dialog?.querySelector('.seat-dialog-close')?.addEventListener('click', closeDialog);
dialog?.querySelector('#seatDialogEvent')?.addEventListener('click', closeDialog);
dialog?.addEventListener('click', event => { if (event.target === dialog) closeDialog(); });
dialog?.addEventListener('close', () => {
  dialogTarget().textContent = '';
  dialogSvg = null;
  syncPlanActivity();
  opener?.focus({ preventScroll: true });
});

const photoModal = $('svPhoto');
$('svPhotoBtn')?.addEventListener('click', () => {
  if (!curSeat || !photoModal) return;
  const photos = curSeat.row < 6 ? ['img/views/v05.jpg', 'img/views/v02.jpg'] : curSeat.row < 15 ? ['img/views/v10.jpg', 'img/views/v02.jpg', 'img/views/v21.jpg'] : ['img/views/v12.jpg', 'img/views/v21.jpg', 'img/views/v07.jpg', 'img/views/v23.jpg'];
  const image = photoModal.querySelector('img');
  image.src = photos[curSeat.index % photos.length];
  image.alt = `Похожий архивный ракурс из зрительного зала, ряд ${curSeat.row}`;
  photoModal.querySelector('figcaption').textContent = `Похожий архивный ракурс, не точный вид с места · ${curSeat.zone.toLowerCase()}, ряд ${curSeat.row}`;
  photoModal.hidden = false;
  photoModal.querySelector('.x').focus();
});
const closePhoto = () => { if (photoModal) { photoModal.hidden = true; $('svPhotoBtn')?.focus({ preventScroll: true }); } };
photoModal?.addEventListener('click', event => { if (event.target === photoModal || event.target.closest('.x')) closePhoto(); });
addEventListener('keydown', event => { if (event.key === 'Escape' && photoModal && !photoModal.hidden) closePhoto(); });

async function createScene() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 720 ? 1.25 : 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('aria-label', 'Интерактивный 3D-зал. Потяните, чтобы осмотреться.');
  box.prepend(renderer.domElement);

  const cvTex = (w, h, draw, rx = 1, ry = 1) => {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(rx, ry); texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
  };
  const paveTex = cvTex(512, 512, (g, w, h) => {
    g.fillStyle = '#D9D7D1'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8500; i++) {
      const v = 105 + rnd() * 105;
      g.fillStyle = `rgba(${v},${v},${v - 3},${.018 + rnd() * .055})`;
      const size = .5 + rnd() * 1.8; g.fillRect(rnd() * w, rnd() * h, size, size);
    }
    g.strokeStyle = 'rgba(116,116,110,.22)'; g.lineWidth = 1.4;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
      g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke();
    }
    for (let stain = 0; stain < 18; stain++) {
      const x = rnd() * w, y = rnd() * h, r = 12 + rnd() * 45, gradient = g.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, 'rgba(83,88,78,.035)'); gradient.addColorStop(1, 'rgba(83,88,78,0)');
      g.fillStyle = gradient; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, 12, 12);
  const barkTex = cvTex(128, 512, (g, w, h) => {
    g.fillStyle = '#D8D5C9'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      const v = 145 + rnd() * 85; g.fillStyle = `rgba(${v},${v},${v - 5},.12)`;
      g.fillRect(rnd() * w, rnd() * h, .5 + rnd(), 2 + rnd() * 9);
    }
    for (let i = 0; i < 62; i++) {
      const x = rnd() * w, y = rnd() * h, length = 7 + rnd() * 35;
      g.fillStyle = `rgba(35,34,29,${.45 + rnd() * .42})`;
      g.beginPath(); g.ellipse(x, y, length / 2, 1 + rnd() * 2.2, (rnd() - .5) * .08, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(238,234,219,.28)'; g.fillRect(x - length * .35, y + 2, length * .7, 1);
    }
  }, 1.4, 3.5);
  const grassTex = cvTex(512, 512, (g, w, h) => {
    g.fillStyle = '#7F9367'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 13000; i++) {
      const light = 26 + rnd() * 24; g.strokeStyle = `hsla(${75 + rnd() * 30},22%,${light}%,${.12 + rnd() * .24})`;
      const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x + (rnd() - .5) * 2, y - 2 - rnd() * 3); g.stroke();
    }
  }, 42, 42);
  const sky = evening => cvTex(1024, 512, (g, w, h) => {
    const gradient = g.createLinearGradient(0, 0, 0, h);
    const colors = evening ? ['#72859B', '#C39486', '#E9B17F', '#E9C89E'] : ['#77A6C5', '#B5CFDC', '#DCE2DE', '#E8E5DA'];
    colors.forEach((color, i) => gradient.addColorStop(i / 3, color)); g.fillStyle = gradient; g.fillRect(0, 0, w, h);
    for (let cloud = 0; cloud < 32; cloud++) {
      const x = rnd() * w, y = rnd() * h * .72, rx = 45 + rnd() * 150, ry = 5 + rnd() * 18;
      const mist = g.createRadialGradient(x, y, 0, x, y, rx);
      mist.addColorStop(0, evening ? 'rgba(244,215,191,.13)' : 'rgba(255,255,250,.20)'); mist.addColorStop(1, 'rgba(255,255,255,0)');
      g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = mist; g.fillRect(x - rx, y - rx, rx * 2, rx * 2); g.restore();
    }
  });
  const skyDay = sky(false), skyEve = sky(true);
  const scene = new THREE.Scene(); scene.background = skyDay; scene.fog = new THREE.Fog('#CBD8D2', 90, 280);
  const camera = new THREE.PerspectiveCamera(54, 1, .08, 900);
  const hemi = new THREE.HemisphereLight('#FFF6E6', '#89977C', .88); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFF1D6', 1.42); sun.position.set(-28, 38, 28); sun.castShadow = true;
  sun.shadow.mapSize.set(innerWidth < 720 ? 1024 : 2048, innerWidth < 720 ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 140 });
  sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; scene.add(sun);
  const front = new THREE.DirectionalLight('#FFFFFF', .36); front.position.set(8, 15, 45); scene.add(front);
  const mat = color => new THREE.MeshLambertMaterial({ color });
  const flat = color => { const material = new THREE.MeshBasicMaterial({ color }); material.toneMapped = false; return material; };
  const o = new THREE.Object3D();
  const setInstance = (mesh, i, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  };
  const meshBox = (w, h, d, material, x, y, z, parent = scene) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ map: grassTex, color: '#96A587', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const HALL_W = 27, HALL_END = 43;
  const hall = meshBox(HALL_W * 2, .16, 47, new THREE.MeshLambertMaterial({ map: paveTex, color: '#C9CDCB' }), 0, .04, 20.5); hall.castShadow = false;
  // Все места стоят на общем ровном полу; никаких искусственных насыпей и торцевых стен.
  const stage = new THREE.Group(); scene.add(stage);
  const logoTexture = await new THREE.TextureLoader().loadAsync('img/logo-horizontal-white.png');
  logoTexture.colorSpace = THREE.SRGBColorSpace;
  const [{ buildTheatreArchitecture }, { GLTFLoader }] = await Promise.all([
    import('./theatre-architecture.js'), import('./vendor/GLTFLoader.js')
  ]);
  const coreScene = (await new GLTFLoader().loadAsync(new URL('./models/theatre-core.glb', import.meta.url).href)).scene;
  const { stageGlow, beams } = buildTheatreArchitecture({ stage, cvTex, meshBox, mat, flat, rnd, logoTexture, coreScene });
  const textureReady = Promise.resolve();

  // Геометрия каждой скамейки строится от средней точки ТРЁХ мест.
  // SVG angle описывает только условный значок на плане и не участвует в 3D.
  // Локальный перед сиденья направлен по -Z, спинка находится по +Z.
  const STAGE_FOCUS = Object.freeze({ x: 0, z: 0 });
  const physicalYaw = s => s.actor ? Math.PI : Math.atan2(s.x - STAGE_FOCUS.x, s.z - STAGE_FOCUS.z);
  const benchGroups = new Map();
  seats.filter(s => s.type === 'bench').forEach(s => {
    const id = s.id.replace(/-\d$/, '');
    if (!benchGroups.has(id)) benchGroups.set(id, []);
    benchGroups.get(id).push(s);
  });
  const benchCenters = [...benchGroups.values()].map(parts => ({
    ...parts[0],
    x: parts.reduce((sum, s) => sum + s.x, 0) / parts.length,
    y: parts.reduce((sum, s) => sum + s.y, 0) / parts.length,
    z: parts.reduce((sum, s) => sum + s.z, 0) / parts.length
  }));
  const localPoint = (s, x, y, z) => {
    const a = physicalYaw(s), c = Math.cos(a), n = Math.sin(a);
    return new THREE.Vector3(s.x + x * c + z * n, s.y + y, s.z - x * n + z * c);
  };
  const localInstance = (mesh, index, s, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const p = localPoint(s, x, y, z);
    setInstance(mesh, index, p.x, p.y, p.z, sx, sy, sz, rx, physicalYaw(s) + ry, rz);
  };
  const BENCH = 42 / 27, SL = 15, BK = 15;
  const seatWoodTex = cvTex(512, 512, (g, w, h) => {
    g.fillStyle = '#806249'; g.fillRect(0, 0, w, h);
    for (let band = 0; band < 90; band++) {
      const y = rnd() * h, light = 28 + rnd() * 18;
      g.strokeStyle = `hsla(27,24%,${light}%,${.08 + rnd() * .16})`;
      g.lineWidth = .35 + rnd() * 1.5; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x * .025 + band) * (1 + rnd() * 1.4));
      g.stroke();
    }
    for (let knot = 0; knot < 9; knot++) {
      const x = rnd() * w, y = rnd() * h;
      for (let ring = 1; ring < 6; ring++) {
        g.strokeStyle = `rgba(42,27,18,${.12 - ring * .012})`; g.lineWidth = 1;
        g.beginPath(); g.ellipse(x, y, ring * 5.5, ring * 1.8, 0, 0, Math.PI * 2); g.stroke();
      }
    }
  }, 1.2, 2.8);
  const wood = new THREE.MeshStandardMaterial({ map: seatWoodTex, bumpMap: seatWoodTex, bumpScale: .018, color: '#F0C0A0', roughness: .76 });
  const woodDark = new THREE.MeshStandardMaterial({ map: seatWoodTex, bumpMap: seatWoodTex, bumpScale: .016, color: '#E7AE90', roughness: .80 });
  const frame = new THREE.MeshStandardMaterial({ color: '#B9C1BF', roughness: .38, metalness: .62 });
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(BENCH / SL - .010, .048, .54), wood, benchCenters.length * SL);
  const backs = new THREE.InstancedMesh(new THREE.BoxGeometry(BENCH / BK - .010, .59, .042), woodDark, benchCenters.length * BK);
  const benchFrames = new THREE.InstancedMesh(new THREE.BoxGeometry(.060, 1, .060), frame, benchCenters.length * 10);
  const benchArms = new THREE.InstancedMesh(new THREE.BoxGeometry(.11, .055, .60), wood, benchCenters.length * 2);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(BENCH + .07, .065, .055), frame, benchCenters.length * 2);
  const feet = new THREE.InstancedMesh(new THREE.BoxGeometry(.20, .045, .17), frame, benchCenters.length * 4);
  const bolts = new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 7, 5), frame, benchCenters.length * 8);
  benchCenters.forEach((s, i) => {
    for (let j = 0; j < SL; j++) localInstance(slats, i * SL + j, s, -BENCH / 2 + (j + .5) * BENCH / SL, .50, -.015);
    for (let j = 0; j < BK; j++) localInstance(backs, i * BK + j, s, -BENCH / 2 + (j + .5) * BENCH / BK, .87, .285, 1, 1, 1, .12);
    [-1, 1].forEach((side, j) => {
      const x = side * (BENCH / 2 + .015), base = i * 10 + j * 5;
      localInstance(benchFrames, base, s, x, .27, -.24, 1, .48, 1, .21);
      localInstance(benchFrames, base + 1, s, x, .27, .28, 1, .49, 1, -.25);
      localInstance(benchFrames, base + 2, s, x, .82, .29, 1, .75, 1, .12);
      localInstance(benchFrames, base + 3, s, x, .445, -.01, 1, .60, 1, Math.PI / 2);
      localInstance(benchFrames, base + 4, s, x, .61, -.20, 1, .33, 1);
      localInstance(benchArms, i * 2 + j, s, x, .79, .015);
      localInstance(feet, i * 4 + j * 2, s, x, .035, -.29);
      localInstance(feet, i * 4 + j * 2 + 1, s, x, .035, .34);
      [-.19, .19].forEach((z, k) => {
        localInstance(bolts, i * 8 + j * 4 + k * 2, s, side * (BENCH / 2 + .052), .44, z);
        localInstance(bolts, i * 8 + j * 4 + k * 2 + 1, s, side * (BENCH / 2 + .052), 1.04, .31);
      });
    });
    localInstance(rails, i * 2, s, 0, .435, .26);
    localInstance(rails, i * 2 + 1, s, 0, .585, .245, 1, 1, 1, .12);
  });
  const chairs = seats.filter(s => s.type === 'chair' || s.type === 'mobile');
  const CS = 7;
  const chairSeats = new THREE.InstancedMesh(new THREE.BoxGeometry(.48, .052, .069), wood, chairs.length * CS);
  const chairBacks = new THREE.InstancedMesh(new THREE.BoxGeometry(.48, .39, .042), woodDark, chairs.length);
  const chairFrames = new THREE.InstancedMesh(new THREE.BoxGeometry(.038, 1, .038), frame, chairs.length * 10);
  const chairArms = new THREE.InstancedMesh(new THREE.BoxGeometry(.065, .045, .52), wood, chairs.length * 2);
  const chairFeet = new THREE.InstancedMesh(new THREE.BoxGeometry(.13, .035, .12), frame, chairs.length * 4);
  const chairRails = new THREE.InstancedMesh(new THREE.BoxGeometry(.54, .05, .04), frame, chairs.length);
  chairs.forEach((s, i) => {
    for (let j = 0; j < CS; j++) localInstance(chairSeats, i * CS + j, s, 0, .48, -.22 + j * .073);
    localInstance(chairBacks, i, s, 0, .84, .245, 1, 1, 1, .10);
    localInstance(chairRails, i, s, 0, .60, .215, 1, 1, 1, .10);
    [-1, 1].forEach((side, j) => {
      const x = side * .265, base = i * 10 + j * 5;
      localInstance(chairFrames, base, s, x, .25, -.24, 1, .47, 1, .18);
      localInstance(chairFrames, base + 1, s, x, .25, .25, 1, .47, 1, -.20);
      localInstance(chairFrames, base + 2, s, x, .72, .25, 1, .91, 1, .10);
      localInstance(chairFrames, base + 3, s, x, .43, 0, 1, .53, 1, Math.PI / 2);
      localInstance(chairFrames, base + 4, s, x, .58, -.18, 1, .30, 1);
      localInstance(chairArms, i * 2 + j, s, x, .745, .015);
      localInstance(chairFeet, i * 4 + j * 2, s, x, .03, -.28);
      localInstance(chairFeet, i * 4 + j * 2 + 1, s, x, .03, .29);
    });
  });
  [slats, backs, benchFrames, benchArms, rails, feet, bolts, chairSeats, chairBacks, chairFrames, chairArms, chairFeet, chairRails].forEach(mesh => { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); });

  // Зрители и музыканты — фотографические силуэты с прозрачным фоном.
  const people = seats.filter(s => !s.service && s.index % 5 !== 0);
  const actors = [
    { x: 0, y: .48, z: .90, angle: 0, actor: true, role: 'vocal' },
    { x: -2.65, y: .48, z: .45, angle: 0, actor: true, role: 'guitar' },
    { x: 2.65, y: .48, z: .45, angle: 0, actor: true, role: 'guitar' },
    { x: -4.25, y: .48, z: -2.30, angle: 0, actor: true, role: 'keys' },
    { x: 1.20, y: .48, z: -3.25, angle: 0, actor: true, role: 'drums' }
  ];
  const allPeople = [...people, ...actors];
  const spriteLoader = new THREE.TextureLoader();
  const spriteTextures = await Promise.all([1, 2, 3, 4].map(async variant => {
    const texture = await spriteLoader.loadAsync(`img/people/person-${variant}.png`);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }));
  const performerTextures = {};
  await Promise.all(['vocal', 'guitar', 'keys', 'drums'].map(async role => {
    const texture = await spriteLoader.loadAsync(`img/people/performer-${role}.png`);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    performerTextures[role] = texture;
  }));
  const foliageTexture = await spriteLoader.loadAsync('img/foliage-birch.png');
  foliageTexture.colorSpace = THREE.SRGBColorSpace; foliageTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const spriteIndices = [0, 0, 0, 0];
  const audienceSprites = spriteTextures.map((map, variant) => new THREE.InstancedMesh(
    new THREE.PlaneGeometry(.92 * map.image.width / map.image.height, .92),
    new THREE.MeshStandardMaterial({ map, alphaTest: .28, roughness: .88, side: THREE.DoubleSide }),
    people.filter((_, index) => index % 4 === variant).length
  ));
  // Только фотографические силуэты: никакого второго слоя из примитивных тел и голов.
  const performerSprites = {}, performerIndices = { vocal: 0, guitar: 0, keys: 0, drums: 0 };
  Object.entries(performerTextures).forEach(([role, map]) => {
    const height = role === 'drums' ? 1.38 : 1.78;
    performerSprites[role] = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(height * map.image.width / map.image.height, height),
      new THREE.MeshStandardMaterial({ map, alphaTest: .08, roughness: .82, side: THREE.DoubleSide, emissive: '#2A1510', emissiveIntensity: .06 }),
      actors.filter(actor => actor.role === role).length
    );
  });
  people.forEach((s, i) => {
    const scale = .93 + rnd() * .13, variant = i % 4;
    localInstance(audienceSprites[variant], spriteIndices[variant]++, s, 0, .96 * scale, .07, scale, scale, scale);
  });
  actors.forEach(s => {
    const height = s.role === 'drums' ? 1.38 : 1.78;
    setInstance(performerSprites[s.role], performerIndices[s.role]++, s.x, s.y + height / 2, s.z);
  });
  [...audienceSprites, ...Object.values(performerSprites)].forEach(mesh => { mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh); });

  // Реальная мелкая листва на alpha-картах: фотографическая фактура без тяжёлых крон.
  const leafTex = foliageTexture;
  const pineTex = cvTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let branch = 0; branch < 72; branch++) {
      const angle = branch * 2.399 + rnd() * .35;
      const spread = Math.sqrt(rnd()) * w * .27;
      const x0 = w / 2 + Math.cos(angle + .8) * spread;
      const y0 = h / 2 + Math.sin(angle + .8) * spread;
      const length = 42 + rnd() * 82;
      const x1 = x0 + Math.cos(angle) * length, y1 = y0 + Math.sin(angle) * length;
      g.strokeStyle = '#756047'; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      for (let needle = 0; needle < 30; needle++) {
        const t = .08 + needle / 32, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        g.strokeStyle = `hsl(${108 + rnd() * 22} 28% ${30 + rnd() * 20}%)`;
        g.lineWidth = 1.15 + rnd() * .65;
        [-1, 1].forEach(side => {
          const a = angle + side * (.72 + rnd() * .28), needleLength = 9 + rnd() * 17;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * needleLength, y + Math.sin(a) * needleLength); g.stroke();
        });
      }
    }
  });
  const leafMaterial = new THREE.MeshStandardMaterial({ map: leafTex, color: '#DCE8DF', emissive: '#304B36', emissiveIntensity: .24, roughness: .94, alphaTest: .30, side: THREE.DoubleSide });
  // У сосен собственная хвоя: берёзовая листва здесь давала неверный силуэт.
  const pineMaterial = new THREE.MeshLambertMaterial({
    map: pineTex, color: '#F2F5E9', emissive: '#263A20', emissiveIntensity: .18,
    alphaTest: .10, side: THREE.DoubleSide
  });
  // Молодые сосны внутри периметра: у задней стены и вдоль боковых кирпичных
  // стен прямо за крайними рядами скамеек — как на фотографиях площадки.
  const pinePositions = [
    { x: -21.0, z: 41.1, h: 3.8 },
    { x: -13.2, z: 41.0, h: 3.5 },
    { x: 13.2, z: 41.0, h: 3.6 },
    { x: 21.0, z: 41.1, h: 4.0 },
    { x: -15.0, z: 12.0, h: 3.2 },
    { x: 15.0, z: 12.0, h: 3.4 },
    { x: -19.6, z: 20.0, h: 3.6 },
    { x: 19.6, z: 20.0, h: 3.3 },
    { x: -22.0, z: 28.0, h: 4.1 },
    { x: 22.0, z: 28.0, h: 3.7 },
    { x: -23.1, z: 36.0, h: 3.9 },
    { x: 23.1, z: 36.0, h: 4.2 }
  ];
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.055, .10, 1, 9), mat('#70503A'), pinePositions.length);
  const crowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.35, 1.35), pineMaterial, pinePositions.length * 12);
  pinePositions.forEach((p, i) => {
    const y = .12, crownScale = p.h / 5.5;
    setInstance(trunks, i, p.x, y + p.h / 2, p.z, .72, p.h, .72);
    for (let level = 0; level < 6; level++) {
      const t = level / 5, radius = (1.40 - t * .65) * crownScale;
      for (let cross = 0; cross < 2; cross++) {
        const index = i * 12 + level * 2 + cross;
        setInstance(crowns, index, p.x, y + p.h * (.32 + t * .60), p.z, radius, (.85 - t * .15) * crownScale, 1, (cross - .5) * .15, cross * Math.PI / 2 + level * .47);
      }
    }
  });
  trunks.castShadow = crowns.castShadow = true; scene.add(trunks, crowns);

  const treeCount = 110;
  const treeTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.085, .19, 1, 10), new THREE.MeshStandardMaterial({ map: barkTex, bumpMap: barkTex, bumpScale: .035, roughness: .96 }), treeCount);
  const branches = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 7), new THREE.MeshStandardMaterial({ map: barkTex, roughness: .96 }), treeCount * 6);
  const nearLeafCount = 180;
  const treeCrowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafMaterial, treeCount * nearLeafCount);
  const leafColors = ['#F4F8F5', '#E4EFE8', '#F7F9F3', '#DCE9E1', '#EFF5EF', '#E5EFE6'];
  const color = new THREE.Color();
  const branchUp = new THREE.Vector3(0, 1, 0), branchDirection = new THREE.Vector3();
  for (let i = 0; i < treeCount; i++) {
    let x, z; const side = rnd();
    if (side < .25) { x = -(HALL_W + 4 + rnd() * 25); z = -10 + rnd() * 80; }
    else if (side < .50) { x = HALL_W + 4 + rnd() * 25; z = -10 + rnd() * 80; }
    else if (side < .75) { x = -65 + rnd() * 130; z = -12 - rnd() * 35; }
    else { x = -58 + rnd() * 116; z = HALL_END + 4 + rnd() * 30; }
    if (Math.abs(x) < 15 && z < 2) z -= 16;
    const height = 13 + rnd() * 5, slender = .72 + rnd() * .32;
    setInstance(treeTrunks, i, x, height / 2, z, slender, height, slender);
    for (let q = 0; q < 6; q++) {
      const angle = q * 2.18 + rnd() * 1.1, length = 1.2 + rnd() * 1.8;
      const start = new THREE.Vector3(x, height * (.32 + q * .105), z);
      const end = new THREE.Vector3(x + Math.cos(angle) * length, start.y + .55 + rnd() * 1.15, z + Math.sin(angle) * length);
      branchDirection.copy(end).sub(start);
      o.position.copy(start).add(end).multiplyScalar(.5);
      o.quaternion.setFromUnitVectors(branchUp, branchDirection.clone().normalize());
      o.scale.set(.020 + (5 - q) * .003, branchDirection.length(), .020 + (5 - q) * .003); o.updateMatrix();
      branches.setMatrixAt(i * 6 + q, o.matrix);
    }
    // Листья распределены по всему объёму кроны, а не выстроены вдоль одной линии.
    for (let leaf = 0; leaf < nearLeafCount; leaf++) {
      const vertical = rnd(), angle = rnd() * Math.PI * 2;
      const envelope = Math.sin(Math.PI * (.08 + vertical * .84));
      const radius = Math.sqrt(rnd()) * (2.00 + height * .12) * envelope;
      const scale = 1.00 + rnd() * .85, index = i * nearLeafCount + leaf;
      setInstance(treeCrowns, index,
        x + Math.cos(angle) * radius,
        height * (.32 + vertical * .62) + (rnd() - .5) * .42,
        z + Math.sin(angle) * radius,
        scale, scale * (.92 + rnd() * .32), 1,
        (rnd() - .5) * 1.2, rnd() * Math.PI * 2, (rnd() - .5) * .7);
      treeCrowns.setColorAt(index, color.set(leafColors[(i + leaf) % leafColors.length]));
    }
  }
  treeTrunks.castShadow = branches.castShadow = treeCrowns.castShadow = true;
  scene.add(treeTrunks, branches, treeCrowns);

  // Непрерывный дальний лес закрывает край земли и повторяет плотный парк на фото.
  const distantCount = 240;
  const distantTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.08, .16, 1, 6), mat('#665C48'), distantCount);
  const distantCrowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafMaterial, distantCount * 40);
  for (let i = 0; i < distantCount; i++) {
    const angle = i / distantCount * Math.PI * 2 + (rnd() - .5) * .035;
    const rx = 65 + rnd() * 44, rz = 58 + rnd() * 40;
    const x = Math.cos(angle) * rx, z = 6 + Math.sin(angle) * rz, height = 12 + rnd() * 7;
    setInstance(distantTrunks, i, x, height / 2, z, 1, height, 1);
    for (let leaf = 0; leaf < 40; leaf++) {
      const vertical = leaf / 39, a = rnd() * Math.PI * 2;
      const radius = Math.sqrt(rnd()) * 4.8 * Math.sin(Math.PI * (.08 + vertical * .84));
      const scale = 2.6 + rnd() * 1.3, index = i * 40 + leaf;
      setInstance(distantCrowns, index, x + Math.cos(a) * radius, height * (.18 + vertical * .76), z + Math.sin(a) * radius,
        scale, scale * (1.02 + rnd() * .20), 1, (rnd() - .5) * .7, rnd() * Math.PI * 2, (rnd() - .5) * .4);
      distantCrowns.setColorAt(index, color.set(leafColors[(i + leaf) % leafColors.length]));
    }
  }
  scene.add(distantTrunks, distantCrowns);

  // Второй, более дальний ярус закрывает светлую полосу тумана у горизонта.
  const farCount = 160;
  const farCrowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), leafMaterial, farCount * 8);
  for (let i = 0; i < farCount; i++) {
    const angle = i / farCount * Math.PI * 2;
    const x = Math.cos(angle) * (115 + rnd() * 30), z = 6 + Math.sin(angle) * (108 + rnd() * 28);
    const height = 16 + rnd() * 7;
    for (let leaf = 0; leaf < 8; leaf++) {
      const vertical = leaf / 7, a = rnd() * Math.PI * 2, radius = Math.sqrt(rnd()) * 6;
      const scale = 4.8 + rnd() * 2.0, index = i * 8 + leaf;
      setInstance(farCrowns, index, x + Math.cos(a) * radius, height * (.18 + vertical * .74), z + Math.sin(a) * radius,
        scale, scale * 1.1, 1, (rnd() - .5) * .4, rnd() * Math.PI * 2, (rnd() - .5) * .3);
      farCrowns.setColorAt(index, color.set(leafColors[(i + leaf) % leafColors.length]));
    }
  }
  scene.add(farCrowns);

  // Камера: быстрый перелёт к месту, свободный осмотр и рендер только при изменениях.
  const camPos = new THREE.Vector3(31, 24, 46), camTo = new THREE.Vector3(), lookCur = new THREE.Vector3(0, 3, 16), lookTo = new THREE.Vector3();
  const from = new THREE.Vector3(), fromLook = new THREE.Vector3(), direction = new THREE.Vector3();
  let t0 = 0, flying = false, yaw = 0, pitch = 0, visible = true, frozen = captureMode, mode = 0, modeTo = 0, modeFrom = 0, modeStart = 0, lastFrame = performance.now(), fps = 60, lastRender = 0, planActive = false;
  let needsRender = true, renderCount = 0, viewportW = 0, viewportH = 0;
  const C = value => new THREE.Color(value);
  const DAY = { sun: C('#FFF1D6'), hemi: C('#FFF6E6'), fog: C('#CBD8D2') }, EVE = { sun: C('#FFB070'), hemi: C('#FFD6B0'), fog: C('#BDA58F') };
  function applyMode(k) {
    sun.color.copy(DAY.sun).lerp(EVE.sun, k); sun.intensity = 1.42 - .66 * k; sun.position.set(-28 - 15 * k, 38 - 27 * k, 28 - 65 * k);
    hemi.color.copy(DAY.hemi).lerp(EVE.hemi, k); hemi.intensity = .88 - .40 * k; front.intensity = .36 - .22 * k;
    stageGlow.intensity = 8 + k * 26;
    scene.fog.color.copy(DAY.fog).lerp(EVE.fog, k); scene.background = k > .5 ? skyEve : skyDay; renderer.toneMappingExposure = 1.02 - .07 * k;
    if (k === 0 || k === 1) renderer.shadowMap.needsUpdate = true;
    needsRender = true;
  }
  function aim(s) {
    // Глаза сидящего человека: немного выше прежней камеры, без взгляда снизу вверх.
    camTo.copy(localPoint(s, 0, 1.64, .10));
    lookTo.set(s.x * .06, 2.05, 1.1);
  }
  function drawImmediate() {
    if (captureMode) render(0);
    else { render(); lastRender = performance.now(); }
  }
  function aimAt(s, instant) {
    aim(s); yaw = pitch = 0; needsRender = true;
    if (instant || planActive || reducedMotion) { camPos.copy(camTo); lookCur.copy(lookTo); flying = false; }
    else { from.copy(camPos); fromLook.copy(lookCur); t0 = performance.now() - 32; flying = true; }
    drawImmediate();
  }
  function setPlanActive(value) {
    const changed = planActive !== value;
    planActive = value;
    if (changed) needsRender = true;
  }
  function overview() {
    camTo.set(32, 29, 66); lookTo.set(0, 3.8, 15); yaw = pitch = 0; needsRender = true;
    if (reducedMotion || captureMode) { camPos.copy(camTo); lookCur.copy(lookTo); flying = false; }
    else { from.copy(camPos); fromLook.copy(lookCur); t0 = performance.now() - 32; flying = true; }
    drawImmediate();
  }
  function stageView() {
    camTo.set(16, 8.2, 28); lookTo.set(0, 4.3, -1.3); yaw = pitch = 0; needsRender = true;
    if (reducedMotion || captureMode) { camPos.copy(camTo); lookCur.copy(lookTo); flying = false; }
    else { from.copy(camPos); fromLook.copy(lookCur); t0 = performance.now() - 32; flying = true; }
    drawImmediate();
  }
  function render(time = performance.now()) {
    const now = typeof time === 'number' ? time : performance.now();
    const dt = Math.max(1, now - lastFrame); lastFrame = now;
    if (dt < 250) fps += ((1000 / dt) - fps) * .04;
    if (!captureMode && Math.abs(modeTo - mode) > .001) {
      const k = reducedMotion ? 1 : Math.min(1, Math.max(0, (now - modeStart) / 320));
      mode = modeFrom + (modeTo - modeFrom) * (1 - Math.pow(1 - k, 3));
      if (k >= 1) mode = modeTo;
      applyMode(mode);
    }
    beams.forEach(beam => { const t = now / 1000 + beam.userData.phase; beam.rotation.z = Math.sin(t * .7) * .24; beam.rotation.x = -.28 + Math.sin(t * .5) * .06; beam.material.opacity = mode * .11; });
    if (flying && !captureMode) {
      const k = Math.min(1, (now - t0) / (reducedMotion ? 1 : 260)), e = 1 - Math.pow(1 - k, 3);
      camPos.lerpVectors(from, camTo, e); camPos.y += Math.sin(Math.PI * e) * 1.35; lookCur.lerpVectors(fromLook, lookTo, e); if (k >= 1) flying = false;
    }
    camera.position.copy(camPos);
    direction.copy(lookCur).sub(camPos);
    const baseYaw = Math.atan2(direction.x, direction.z), basePitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z));
    const Y = baseYaw + yaw, P = basePitch + pitch;
    camera.lookAt(camPos.x + Math.sin(Y) * Math.cos(P), camPos.y + Math.sin(P), camPos.z + Math.cos(Y) * Math.cos(P));
    renderer.render(scene, camera);
    renderCount += 1;
    needsRender = false;
  }
  const resize = () => {
    const canvas = renderer.domElement, w = canvas.clientWidth || box.clientWidth, h = canvas.clientHeight || Math.round(w * .75);
    if (!w || !h || (w === viewportW && h === viewportH)) return;
    viewportW = w; viewportH = h;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = camera.aspect < .8 ? 62 : 54; camera.updateProjectionMatrix();
    needsRender = true;
    render(Number(params.get('t') || 0) * 1000);
  };
  addEventListener('resize', resize); new ResizeObserver(resize).observe(box); resize();
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) needsRender = true;
  }, { rootMargin: '160px' }).observe(box);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) needsRender = true; });
  let drag = null, holdTimer = null, holdStart = null, orbiting = false;
  const pointers = new Map();
  const tip = box.querySelector('.seat-tip');
  const tipDefault = tip?.textContent || '';
  const centroid = () => {
    const pts = [...pointers.values()];
    return { x: pts.reduce((sum, pt) => sum + pt.x, 0) / pts.length, y: pts.reduce((sum, pt) => sum + pt.y, 0) / pts.length };
  };
  const clearHold = () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } holdStart = null; box.classList.remove('holding'); if (tip) tip.textContent = tipDefault; };
  const setOrbiting = on => {
    orbiting = on;
    box.classList.toggle('orbiting', on);
    box.style.touchAction = on ? 'none' : '';
    if (on) {
      box.classList.add('grab');
      if (tip) tip.textContent = 'Ведите пальцем · отпустите — скролл';
      if (navigator.vibrate) navigator.vibrate(12);
    } else if (!pointers.size) box.classList.remove('grab');
  };
  box.addEventListener('pointerdown', event => {
    if (event.target.closest('button,a') || event.target !== renderer.domElement) return;
    if (event.pointerType === 'mouse') {
      event.preventDefault(); flying = false;
      drag = { x: event.clientX, y: event.clientY, yaw, pitch, free: true };
      box.setPointerCapture(event.pointerId); box.classList.add('grab'); needsRender = true;
      return;
    }
    flying = false;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      clearHold();
      const c = centroid();
      drag = { x: c.x, y: c.y, yaw, pitch, free: true };
      try { box.setPointerCapture(event.pointerId); } catch {}
      setOrbiting(true);
      return;
    }
    holdStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    box.classList.add('holding');
    if (tip) tip.textContent = 'Держите…';
    holdTimer = setTimeout(() => {
      holdTimer = null;
      if (!holdStart) return;
      setOrbiting(true);
      drag = { x: holdStart.x, y: holdStart.y, yaw, pitch, free: true };
      needsRender = true;
    }, 380);
  });
  box.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') {
      if (!drag) return;
      yaw = clamp(drag.yaw - (event.clientX - drag.x) * .004, -1.15, 1.15);
      pitch = clamp(drag.pitch + (event.clientY - drag.y) * .003, -.38, .5);
      drag.x = event.clientX; drag.y = event.clientY; drag.yaw = yaw; drag.pitch = pitch;
      needsRender = true;
      return;
    }
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (holdStart && event.pointerId === holdStart.id && !orbiting) {
      if (Math.hypot(event.clientX - holdStart.x, event.clientY - holdStart.y) > 12) clearHold();
      return;
    }
    if (!orbiting || !drag) return;
    const c = centroid();
    yaw = clamp(drag.yaw - (c.x - drag.x) * .0045, -1.15, 1.15);
    pitch = clamp(drag.pitch + (c.y - drag.y) * .0035, -.38, .5);
    drag.x = c.x; drag.y = c.y; drag.yaw = yaw; drag.pitch = pitch;
    needsRender = true;
  });
  const endDrag = () => { drag = null; clearHold(); setOrbiting(false); box.classList.remove('grab'); needsRender = true; };
  const releasePointer = event => {
    pointers.delete(event.pointerId);
    if (event.pointerType === 'mouse') { drag = null; box.classList.remove('grab'); return; }
    if (!pointers.size) endDrag();
    else if (orbiting) {
      const c = centroid();
      if (drag) { drag.x = c.x; drag.y = c.y; drag.yaw = yaw; drag.pitch = pitch; }
      if (pointers.size < 2) { clearHold(); setOrbiting(false); drag = null; box.classList.remove('grab'); }
    }
  };
  box.addEventListener('contextmenu', event => event.preventDefault());
  box.addEventListener('pointerup', releasePointer); box.addEventListener('pointercancel', releasePointer);
  document.querySelectorAll('.sv-mode [data-m]').forEach(button => button.addEventListener('click', () => {
    modeFrom = mode; modeTo = button.dataset.m === 'eve' ? 1 : 0; modeStart = performance.now(); needsRender = true;
    if (reducedMotion || captureMode) { mode = modeTo; applyMode(mode); if (captureMode) render(0); }
    document.querySelectorAll('.sv-mode [data-m]').forEach(item => { const active = item === button; item.classList.toggle('on', active); item.setAttribute('aria-pressed', String(active)); });
  }));
  const loop = (now = performance.now()) => {
    const animated = flying || Boolean(drag) || Math.abs(modeTo - mode) > .001;
    const due = !animated || now - lastRender >= 1000 / 60;
    if (visible && !frozen && !document.hidden && (animated || needsRender) && due) {
      render(now); lastRender = now;
    }
    requestAnimationFrame(loop);
  };
  return textureReady.then(() => {
    sceneApi = { aimAt, overview, stageView, setPlanActive };
    syncPlanActivity();
    window.__seek = t => { frozen = true; render(Number(t) * 1000); };
    window.__capture = t => { const prior = frozen; frozen = true; render(Number(t) * 1000); return prior; };
    window.__restore = prior => { frozen = typeof prior === 'boolean' ? prior : captureMode; render(0); };
    window.__seatScene = {
      pick: id => pick(id), overview, stageView,
      inspect: (position, target) => {
        camPos.fromArray(position); camTo.fromArray(position); lookCur.fromArray(target); lookTo.fromArray(target);
        from.copy(camPos); fromLook.copy(lookCur); yaw = pitch = 0; flying = false; needsRender = true; render(0);
      },
      get selected() { return curSeat ? { id: curSeat.id, row: curSeat.row, num: curSeat.num, side: curSeat.sec } : null; },
      get camera() { return [...camera.position.toArray(), ...lookCur.toArray()]; },
      get yaw() { return yaw; },
      get stats() { return { seats: seats.length, selectable: seats.filter(s => !s.service).length, service: seats.filter(s => s.service).length, benches: benchCenters.length, chairs: chairs.length, people: allPeople.length, trees: treeCount + distantCount + farCount + pinePositions.length, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, fps: Math.round(fps), renderCount, animating: flying }; },
      get orientationAudit() {
        const dots = [...benchCenters, ...chairs].map(s => {
          const yaw = physicalYaw(s), dx = STAGE_FOCUS.x - s.x, dz = STAGE_FOCUS.z - s.z;
          return (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.hypot(dx, dz);
        });
        return {
          count: dots.length,
          minDot: Math.min(...dots),
          facingAway: dots.filter(dot => dot < 0).length,
          misalignedOver1deg: dots.filter(dot => dot < Math.cos(Math.PI / 180)).length
        };
      },
      capture: () => { renderer.render(scene, camera); renderCount += 1; return renderer.domElement.toDataURL('image/png'); }
    };
    quickSeat(10, 'center', true);
    render(Number(params.get('t') || 0) * 1000);
    window.__SCENE_READY__ = true;
    if (!captureMode) loop();
  });
}

(async () => {
  try {
    const svg = await loadPlan();
    buildSeatData(svg);
    buildInteraction(svg);
    await createScene();
  } catch (error) {
    console.error(error);
    window.__SCENE_ERROR__ = String(error?.message || error);
    box.classList.add('scene-error');
    const tip = box.querySelector('.seat-tip');
    if (tip) tip.textContent = '3D-вид недоступен на этом устройстве';
    if (!plan.querySelector('svg')) plan.innerHTML = '<img src="img/seating-plan.webp" alt="Оригинальная схема зала Летнего театра" width="2595" height="1430">';
  }
})();
