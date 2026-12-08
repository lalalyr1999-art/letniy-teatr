const params = new URLSearchParams(location.search);
const season = params.get('season') || '';
const eventIndex = Number(params.get('event'));
const backLink = document.getElementById('eventBack');
const title = document.getElementById('eventTitle');
const seasonLabel = document.getElementById('eventSeason');
const status = document.getElementById('eventStatus');

function showError(message) {
  status.textContent = message;
  status.hidden = false;
  document.getElementById('eventDetail').hidden = true;
  document.getElementById('eventRelated').hidden = true;
}

function normalize2025(card) {
  const date = card.querySelector('.event-date');
  const description = date?.nextElementSibling;
  const result = { date: date?.textContent.replace(/\s*\|\s*$/, '').trim() || '', descriptions: [] };
  const paragraphs = [...card.querySelectorAll('.event-body > p:not(.event-date)')];
  let first = true;
  paragraphs.forEach(paragraph => {
    let text = paragraph.textContent.trim();
    if (first && description === paragraph) {
      const match = text.match(/^([А-ЯЁ]{2,3})\s*\|\s*(?:(\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?)\s*)?/);
      if (match) {
        result.date = [result.date, match[1], match[2]].filter(Boolean).join(' · ');
        text = text.slice(match[0].length).trim();
      }
    }
    first = false;
    if (text) result.descriptions.push(text);
  });
  return result;
}

function addParagraph(container, text, className = '') {
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  if (className) paragraph.className = className;
  container.appendChild(paragraph);
}

function renderRelated(stories) {
  const related = document.getElementById('eventRelated');
  const indexes = [eventIndex - 1, eventIndex + 1].filter(index => index >= 0 && index < stories.length);
  if (!indexes.length) return;
  const label = document.createElement('p');
  label.className = 'event-related-label';
  label.textContent = 'Смотрите также';
  const links = document.createElement('div');
  links.className = 'event-related-links';
  indexes.forEach(index => {
    const link = document.createElement('a');
    link.href = `event.html?season=2025&event=${index}`;
    const number = document.createElement('span');
    number.textContent = index < eventIndex ? 'Предыдущая история' : 'Следующая история';
    const name = document.createElement('b');
    name.textContent = stories[index].title;
    link.append(number, name);
    links.appendChild(link);
  });
  related.append(label, links);
  related.hidden = false;
}

async function loadEvent() {
  if (!/^20\d{2}$/.test(season) || !Number.isInteger(eventIndex) || eventIndex < 0) {
    showError('Некорректная ссылка на событие. Вернитесь в архив и выберите карточку.');
    return;
  }

  const [archiveResponse, stories] = await Promise.all([
    fetch('archive.html'),
    season === '2025' ? fetch('stories2025.json').then(response => {
      if (!response.ok) throw new Error(`Материалы: HTTP ${response.status}`);
      return response.json();
    }) : Promise.resolve(null)
  ]);
  if (!archiveResponse.ok) throw new Error(`Архив: HTTP ${archiveResponse.status}`);
  const source = new DOMParser().parseFromString(await archiveResponse.text(), 'text/html');
  const seasonSection = source.getElementById(season);
  const card = seasonSection?.querySelectorAll('.event-card')[eventIndex];
  const archiveHeading = card?.querySelector('h3')?.textContent.trim();
  const story = stories?.[eventIndex] || null;
  const heading = story?.title || archiveHeading;
  if (!card || !heading) {
    showError('Это событие не найдено. Вернитесь в архив и выберите другую карточку.');
    return;
  }

  backLink.href = story ? 'index.html#legends' : `archive.html#${season}`;
  backLink.textContent = story ? '← Все истории сезона' : '← К архиву событий';
  const date = card.querySelector('.event-date')?.textContent.trim() || '';
  const descriptions = [...card.querySelectorAll('.event-body > p:not(.event-date)')].map(p => p.textContent.trim()).filter(Boolean);
  const normalized = season === '2025' ? normalize2025(card) : { date, descriptions };
  const image = card.querySelector('img');
  const age = story?.age ?? card.querySelector('.age')?.textContent.trim() ?? '';
  const official = card.querySelector('h3 a[href^="http"], .event-body > a.text-link[href^="http"]')?.getAttribute('href') || '';

  title.textContent = heading;
  document.title = `${heading} — Летний театр`;
  seasonLabel.textContent = story ? 'Истории Летнего театра · сезон 2025' : `Архив · сезон ${season}`;
  document.getElementById('eventDate').textContent = story?.date || normalized.date;
  document.getElementById('eventDate').hidden = !(story?.date || normalized.date);
  const ageElement = document.getElementById('eventAge');
  ageElement.textContent = age;
  ageElement.hidden = !age;

  const media = document.getElementById('eventMedia');
  const detail = document.getElementById('eventDetail');
  const imageSource = story?.image || image?.getAttribute('src');
  if (imageSource) {
    const photo = document.getElementById('eventImage');
    photo.src = imageSource;
    photo.alt = image?.getAttribute('alt') || `Фотография: ${heading}`;
    media.hidden = false;
    detail.classList.add('has-media');
  }
  detail.classList.toggle('is-story', Boolean(story));

  const description = document.getElementById('eventDescription');
  description.replaceChildren();
  if (story) {
    addParagraph(description, story.intro, 'event-story-intro');
    (story.paragraphs || []).forEach(text => addParagraph(description, text));
    if (story.interview?.length) {
      const interview = document.createElement('div');
      interview.className = 'event-interview';
      story.interview.forEach(item => {
        const block = document.createElement('section');
        block.className = 'event-interview-item';
        const question = document.createElement('h3');
        question.textContent = item.q;
        const answer = document.createElement('p');
        answer.textContent = item.a;
        block.append(question, answer);
        interview.appendChild(block);
      });
      description.appendChild(interview);
    }
  } else {
    normalized.descriptions.forEach(text => addParagraph(description, text));
  }
  description.hidden = !description.children.length;

  const officialLink = document.getElementById('eventOfficial');
  const sourceLink = story?.source?.url || official;
  if (sourceLink) {
    officialLink.href = sourceLink;
    officialLink.textContent = story?.source?.label || 'Официальная страница события ↗';
    officialLink.hidden = false;
  }
  status.hidden = true;
  detail.hidden = false;
  if (stories) renderRelated(stories);
}

loadEvent().catch(() => showError('Не удалось загрузить описание события. Проверьте соединение и откройте ссылку ещё раз.'));
