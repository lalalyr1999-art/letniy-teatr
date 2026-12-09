(() => {
  const form = document.getElementById('orgForm');
  if (!form) return;
  const status = document.getElementById('orgStatus');
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const subject = `Заявка на событие в Летнем театре — ${data.get('name')}`;
    const body = [
      `Имя: ${data.get('name')}`,
      `Телефон: ${data.get('phone')}`,
      `Желаемая дата: ${data.get('date') || 'не указана'}`,
      `Тип события: ${data.get('type')}`,
      '',
      String(data.get('description') || '')
    ].join('\n');
    status.textContent = 'Откроется почтовая программа с заполненной заявкой. Отправьте письмо, чтобы передать заявку организаторам.';
    window.location.href = `mailto:theater@park-cpkio.ru?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
})();
