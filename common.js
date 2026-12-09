(() => {
  const header = document.querySelector('header');
  const updateHeader = () => header?.classList.toggle('scrolled', window.scrollY > 4);
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  const modal = document.createElement('div');
  modal.className = 'subscribe-modal';
  modal.id = 'subscribeModal';
  modal.hidden = true;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'subscribeTitle');
  modal.innerHTML = `
    <div class="subscribe-box">
      <button class="subscribe-close" type="button" aria-label="Закрыть подписку">×</button>
      <h2 id="subscribeTitle">Анонсы на почту</h2>
      <p>Новые события, изменения в афише и специальные предложения Летнего театра.</p>
      <form class="subscribe-form">
        <label for="subscribeEmail">Ваш e-mail</label>
        <input id="subscribeEmail" name="email" type="email" autocomplete="email" required placeholder="name@example.ru">
        <button class="pill btn-red button" type="submit">Подписаться письмом</button>
        <p class="subscribe-consent">Нажимая кнопку, вы соглашаетесь с <a href="policy.html">политикой конфиденциальности</a>. В локальной версии заявка оформляется письмом через вашу почтовую программу; автоматическая отправка будет подключена при публикации.</p>
      </form>
      <div class="subscribe-status" role="status" aria-live="polite"></div>
    </div>`;
  document.body.appendChild(modal);

  const input = modal.querySelector('input');
  const status = modal.querySelector('.subscribe-status');
  const closeButton = modal.querySelector('.subscribe-close');
  let lastFocus = null;
  let previousOverflow = '';

  function open(trigger) {
    const menuButton = trigger?.closest('#mnu') ? document.getElementById('burger') : trigger?.closest('#siteNav') ? document.querySelector('.menu-button') : null;
    if (menuButton?.getAttribute('aria-expanded') === 'true') menuButton.click();
    lastFocus = menuButton || trigger || document.activeElement;
    previousOverflow = document.body.style.overflow;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    status.textContent = '';
    closeButton.focus({ preventScroll: true });
  }

  function close() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = previousOverflow;
    lastFocus?.focus({ preventScroll: true });
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-subscribe-open]');
    if (trigger) {
      event.preventDefault();
      open(trigger);
    }
  });
  closeButton.addEventListener('click', close);
  modal.addEventListener('click', event => { if (event.target === modal) close(); });
  document.addEventListener('keydown', event => {
    if (modal.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...modal.querySelectorAll('a[href],button:not([disabled]),input')].filter(el => el.getClientRects().length);
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  modal.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const email = input.value.trim();
    const subject = 'Подписка на анонсы Летнего театра';
    const body = `Прошу подписать на анонсы Летнего театра: ${email}`;
    status.textContent = 'Сейчас откроется почтовая программа с готовым письмом. Отправьте его, чтобы завершить заявку на подписку.';
    window.location.href = `mailto:theater@park-cpkio.ru?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
})();
