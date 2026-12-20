import { getCommons, getQuestions, QUESTION_PAGE_SIZE, SEATS } from './parliament.mjs';

const byId = id => document.getElementById(id);
const commonsStatus = byId('commons-status');
const questionStatus = byId('question-status');
const chart = byId('chamber');
const legend = byId('party-legend');
const memberSearch = byId('member-search');
const questionForm = byId('question-form');
const questions = byId('question-results');
const pages = byId('question-pages');
const number = new Intl.NumberFormat('en-GB');
const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Europe/London' });
const portraitCredits = 'https://www.parliament.uk/site-information/copyright-parliament/use-of-parliamentary-photographic-images/official-portraits-copyright-information/';
const snapshot = fetch('snapshot.json').then(response => {
  if (!response.ok) throw new Error('Snapshot unavailable');
  return response.json();
}).catch(() => null);

let members = [];
let seatButtons = [];
let selectedSeat;
let selectedParty;
let questionQuery = { term: '', house: '', status: 'Answered', page: 0 };
let questionRequest = 0;
let questionData;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function link(label, href, className) {
  const anchor = element('a', label, className);
  anchor.href = href;
  return anchor;
}

function date(value) {
  return day.format(new Date(value));
}

function partyColour(member) {
  const overrides = { 'Restore Britain': '#7861a9', Speaker: '#352c3d', Vacant: '#e0e4dd' };
  return overrides[member.party] ?? (/^[0-9a-f]{6}$/i.test(member.colour) ? `#${member.colour}` : '#7c8a86');
}

function seatPositions() {
  const radii = Array.from({ length: 15 }, (_, index) => 102 + 15 * index);
  const radiusSum = radii.reduce((sum, radius) => sum + radius, 0);
  let allocated = 0;
  let cumulative = 0;
  return radii.flatMap(radius => {
    cumulative += radius;
    const total = Math.round(SEATS * cumulative / radiusSum);
    const rowCount = total - allocated;
    allocated = total;
    return Array.from({ length: rowCount }, (_, index) => {
      const angle = Math.PI * (1 - (index + .5) / rowCount);
      return { angle, radius, x: 50 + 100 * radius * Math.cos(angle) / 680,
        y: 98 - 100 * radius * Math.sin(angle) / 340 };
    });
  }).sort((a, b) => b.angle - a.angle || b.radius - a.radius);
}

function selectMember(member) {
  selectedSeat = String(member.seatId ?? member.id);
  const card = byId('member-card');
  if (!member.id) {
    card.replaceChildren(element('p', 'This Commons seat is currently vacant.', 'member-details'));
  } else {
    const photo = element('img', '', 'member-photo');
    const credit = link('© House of Commons · Portrait credits', portraitCredits, 'credit');
    photo.alt = `Official portrait of ${member.name}`;
    photo.src = `https://members-api.parliament.uk/api/Members/${member.id}/Thumbnail`;
    photo.addEventListener('error', () => {
      photo.replaceWith(element('p', 'Portrait unavailable', 'member-details'));
      credit.remove();
    }, { once: true });
    card.replaceChildren(photo, element('h4', member.name, 'member-name'),
      element('p', `${member.constituency} · ${member.party}`, 'member-details'),
      link('UK Parliament profile', `https://members.parliament.uk/member/${member.id}/`), credit);
  }
  for (const button of seatButtons) {
    const active = button.dataset.member === selectedSeat;
    button.setAttribute('aria-pressed', String(active));
    button.tabIndex = active ? 0 : -1;
  }
}

function filterParty(party) {
  selectedParty = selectedParty === party ? undefined : party;
  for (const button of legend.children) {
    button.setAttribute('aria-pressed', String(button.dataset.party === selectedParty));
  }
  for (const button of seatButtons) {
    button.classList.toggle('dimmed', Boolean(selectedParty) && button.dataset.party !== selectedParty);
  }
}

function renderCommons(data) {
  members = data.members;
  const grouped = new Map();
  for (const member of members) {
    if (!grouped.has(member.party)) grouped.set(member.party, []);
    grouped.get(member.party).push(member);
  }
  const vacancies = SEATS - members.length;
  if (vacancies) {
    grouped.set('Vacant', Array.from({ length: vacancies }, (_, index) => ({
      id: null, seatId: `vacant-${index}`, party: 'Vacant', name: 'Vacant seat'
    })));
  }
  const parties = [...grouped].sort(([nameA, a], [nameB, b]) =>
    Number(nameA === 'Vacant') - Number(nameB === 'Vacant') ||
    Number(Boolean(b[0].government)) - Number(Boolean(a[0].government)) ||
    b.length - a.length || nameA.localeCompare(nameB, 'en-GB'));
  const government = members.filter(member => member.government);
  const margin = government.length * 2 - members.length;
  byId('government-seats').textContent = government.length ? number.format(government.length) : '–';
  byId('government-party').textContent = [...new Set(government.map(member => member.party))].join(' + ');
  byId('majority-seats').textContent = government.length ? (margin > 0 ? `+${margin}` : String(margin)) : '–';

  const roster = parties.flatMap(([, group]) => group);
  seatButtons = seatPositions().map(({ x, y }, index) => {
    const member = roster[index];
    const button = element('button', '', 'seat');
    button.type = 'button';
    button.dataset.party = member.party;
    button.dataset.member = String(member.seatId ?? member.id);
    button.style.setProperty('--seat', partyColour(member));
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    const label = member.id ? `${member.name}, ${member.constituency}, ${member.party}` : member.name;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', () => selectMember(member));
    return button;
  });
  chart.replaceChildren(...seatButtons);
  legend.replaceChildren(...parties.map(([party, group]) => {
    const button = element('button');
    button.type = 'button';
    button.dataset.party = party;
    const swatch = element('span', '', 'swatch');
    swatch.style.setProperty('--seat', partyColour(group[0]));
    swatch.setAttribute('aria-hidden', 'true');
    button.append(swatch, element('span', `${party} ${group.length}`));
    button.addEventListener('click', () => filterParty(party));
    return button;
  }));

  const previousParty = selectedParty;
  selectedParty = undefined;
  filterParty(previousParty);
  const member = roster.find(item => String(item.seatId ?? item.id) === selectedSeat) ??
    government[0] ?? members[0];
  selectMember(member);
  renderMemberResults();
}

chart.addEventListener('keydown', event => {
  const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  const current = seatButtons.indexOf(event.target);
  if (!direction || current < 0) return;
  event.preventDefault();
  const next = seatButtons[(current + direction + seatButtons.length) % seatButtons.length];
  seatButtons[current].tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
});

function searchKey(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('en-GB');
}

function renderMemberResults() {
  const term = searchKey(memberSearch.value.trim());
  const list = byId('member-results');
  list.hidden = !term;
  if (!term) {
    list.replaceChildren();
    return;
  }
  const matches = members.filter(member => searchKey(`${member.name} ${member.constituency}`).includes(term));
  const options = matches.slice(0, 8).map(member => {
    const button = element('button', `${member.name} · ${member.constituency}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      memberSearch.value = '';
      memberSearch.focus();
      renderMemberResults();
      if (selectedParty && selectedParty !== member.party) filterParty(selectedParty);
      selectMember(member);
    });
    return button;
  });
  if (!matches.length) options.push(element('p', 'No matching MPs.'));
  if (matches.length > 8) options.push(element('p', `${matches.length} matches. Keep typing to narrow the list.`));
  list.replaceChildren(...options);
}

memberSearch.addEventListener('input', renderMemberResults);

function questionUrl(question) {
  const house = question.house === 'Lords' ? 'lords' : 'commons';
  return `https://questions-statements.parliament.uk/written-questions/detail/${question.dateTabled.slice(0, 10)}/${encodeURIComponent(question.uin)}#${house}`;
}

function questionText(text) {
  // Read Parliamentary markup as text and retain safe inline links.
  const parsed = document.createElement('template');
  parsed.innerHTML = text;
  for (const node of parsed.content.querySelectorAll('script,style,iframe')) node.remove();
  for (const node of parsed.content.querySelectorAll('br,p,li,tr')) node.after('\n');
  const content = document.createDocumentFragment();
  const walker = document.createTreeWalker(parsed.content, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const anchor = node.parentElement?.closest('a[href]');
    const href = anchor?.getAttribute('href');
    if (href && /^https?:\/\//i.test(href)) {
      content.append(link(node.textContent, href));
    } else {
      content.append(...node.textContent.split(/(https?:\/\/[^\s<>"]+)/g).map((part, index) =>
        index % 2 ? link(part, part) : document.createTextNode(part)));
    }
  }
  return content;
}

function renderQuestion(item) {
  const details = element('details', '', 'question');
  const body = element('div', '', 'question-body');
  const prompt = element('p', '', 'answer-copy');
  const reply = element('div', '', 'answer-copy');
  prompt.append(questionText(item.question ?? ''));
  reply.append(questionText(item.answer || (item.withdrawn ? 'This question was withdrawn.' : 'No answer has been published yet.')));
  const answerMeta = [item.answerer, item.dateAnswered && `Answered ${date(item.dateAnswered)}`,
    item.corrected && 'Corrected answer'].filter(Boolean).join(' · ');
  body.append(element('h3', 'Question'), prompt, element('h3', item.holding ? 'Holding answer' : 'Answer'));
  if (answerMeta) body.append(element('p', answerMeta, 'source-status'));
  body.append(reply, link(`Read on UK Parliament · ${item.uin}`, questionUrl(item)));
  details.append(element('summary', item.heading || `Written question ${item.uin}`),
    element('p', [item.house, item.asker, `Tabled ${date(item.dateTabled)}`].filter(Boolean).join(' · '), 'question-meta'),
    body);
  return details;
}

function renderQuestions(data, query, fromSnapshot = false) {
  questions.replaceChildren(...data.items.map(renderQuestion));
  questionData = { ...data, fromSnapshot };
  if (!data.items.length) questions.append(element('p', 'No written questions match these filters.'));
  questionStatus.textContent = fromSnapshot
    ? `Saved answers from ${date(data.fetchedAt)}. Search or refresh the page to request live results.`
    : `${number.format(data.total)} ${data.total === 1 ? 'question' : 'questions'} · UK Parliament`;
  const totalPages = Math.ceil(data.total / QUESTION_PAGE_SIZE);
  pages.hidden = fromSnapshot || totalPages < 2;
  byId('page-label').textContent = `Page ${query.page + 1} of ${totalPages}`;
  byId('prev').disabled = query.page === 0;
  byId('next').disabled = query.page + 1 >= totalPages;
}

async function loadQuestions(query) {
  const request = ++questionRequest;
  questionStatus.textContent = 'Loading written questions…';
  pages.hidden = true;
  try {
    const data = await getQuestions(query);
    if (request !== questionRequest) return;
    questionQuery = query;
    renderQuestions(data, query);
  } catch {
    if (request !== questionRequest) return;
    if (!questionData) {
      const saved = (await snapshot)?.questions;
      if (request !== questionRequest) return;
      if (saved) renderQuestions(saved, questionQuery, true);
      else questionStatus.textContent = 'Parliament’s Questions API is unavailable. Try searching again.';
    } else {
      questionStatus.textContent = 'Could not load those results. The previous results are still displayed.';
      pages.hidden = questionData.total <= QUESTION_PAGE_SIZE || questionData.fromSnapshot;
    }
  }
}

questionForm.addEventListener('submit', event => {
  event.preventDefault();
  const form = new FormData(questionForm);
  loadQuestions({ term: form.get('term').trim(), house: form.get('house'), status: form.get('status'), page: 0 });
});

for (const [id, offset] of [['prev', -1], ['next', 1]]) {
  byId(id).addEventListener('click', () => {
    loadQuestions({ ...questionQuery, page: questionQuery.page + offset });
  });
}

async function loadCommons() {
  const saved = (await snapshot)?.commons;
  let cached;
  try { cached = JSON.parse(localStorage.getItem('parliament-watch-commons-v1')); } catch { /* Storage is optional. */ }
  const baseline = cached?.fetchedAt > saved?.fetchedAt ? cached : (saved ?? cached);
  if (baseline) {
    renderCommons(baseline);
    commonsStatus.textContent = `Commons roster · ${date(baseline.fetchedAt)}`;
  }
  if (baseline && Date.now() - new Date(baseline.fetchedAt).getTime() < 30 * 60 * 1000) return;
  try {
    const data = await getCommons();
    renderCommons(data);
    commonsStatus.textContent = `Commons roster · ${date(data.fetchedAt)}`;
    try { localStorage.setItem('parliament-watch-commons-v1', JSON.stringify(data)); } catch { /* Storage is optional. */ }
  } catch {
    commonsStatus.textContent = baseline
      ? `Saved Commons roster · ${date(baseline.fetchedAt)}`
      : 'Parliament’s Members API is unavailable.';
  }
}

loadCommons();
loadQuestions(questionQuery);
