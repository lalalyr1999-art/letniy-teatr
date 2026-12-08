const normalize2025Card = card => {
  const date = card.querySelector('.event-date');
  const description = date?.nextElementSibling;
  if (!date || description?.tagName !== 'P') return;

  const cleanDate = date.textContent.replace(/\s*\|\s*$/, '').trim();
  const match = description.textContent.match(/^([А-ЯЁ]{2,3})\s*\|\s*(?:(\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?)\s*)?/);
  if (!match) {
    date.textContent = cleanDate;
    return;
  }

  const [, weekday, time] = match;
  date.textContent = [cleanDate, weekday, time].filter(Boolean).join(' · ');
  description.textContent = description.textContent.slice(match[0].length).trim();
};

document.querySelectorAll('.season').forEach(season => {
  const seasonId = season.id;
  season.querySelectorAll('.event-card').forEach((card, index) => {
    if (seasonId === '2025') normalize2025Card(card);

    const heading = card.querySelector('h3');
    if (!heading) return;
    const localHref = `event.html?season=${encodeURIComponent(seasonId)}&event=${index}`;
    let link = heading.querySelector('a[href]');
    if (!link) {
      link = document.createElement('a');
      link.textContent = heading.textContent.trim();
      heading.replaceChildren(link);
    }
    link.href = localHref;
    link.removeAttribute('target');
    link.removeAttribute('rel');

    const image = card.querySelector(':scope > img');
    if (image) {
      const imageLink = document.createElement('a');
      imageLink.href = localHref;
      imageLink.setAttribute('aria-label', `Подробнее: ${heading.textContent.trim()}`);
      image.replaceWith(imageLink);
      imageLink.appendChild(image);
    }

    const wrappedImage = card.querySelector(':scope > a > img');
    if (wrappedImage) {
      const imageLink = wrappedImage.parentElement;
      imageLink.href = localHref;
      imageLink.removeAttribute('target');
      imageLink.removeAttribute('rel');
      imageLink.setAttribute('aria-label', `Подробнее: ${heading.textContent.trim()}`);
    }
  });
});
