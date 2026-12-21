export const SEATS = 650;
export const QUESTION_PAGE_SIZE = 12;
const MEMBERS = 'https://members-api.parliament.uk';
const QUESTIONS = 'https://questions-statements-api.parliament.uk';

async function getJson(base, path, parameters, timeout = 15000) {
  const url = new URL(path, base);
  url.search = new URLSearchParams(parameters);
  const request = () => fetch(url, { signal: AbortSignal.timeout(timeout) });
  let response;
  if (typeof window === 'undefined') {
    response = await request();
  } else {
    // Parliament's caches do not always vary their responses by Origin.
    url.searchParams.set('_client', 'parliament-watch');
    try {
      response = await request();
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      url.searchParams.set('_client', `parliament-watch-${Date.now()}`);
      response = await request();
    }
  }
  if (!response.ok) throw new Error(`Parliament API returned ${response.status}`);
  return response.json();
}

export async function getCommons() {
  const take = 20;
  const getPage = skip => getJson(MEMBERS, '/api/Members/Search', {
    House: 1, IsCurrentMember: true, skip, take
  });
  const first = await getPage(0);
  const members = first.items.map(item => item.value);
  for (let skip = take; skip < first.totalResults; skip += take * 6) {
    const pages = await Promise.all(
      Array.from({ length: Math.min(6, Math.ceil((first.totalResults - skip) / take)) },
        (_, index) => getPage(skip + index * take))
    );
    members.push(...pages.flatMap(page => page.items.map(item => item.value)));
  }
  const constituencies = new Set(members.map(member => member.latestHouseMembership?.membershipFromId));
  if (!members.length || members.length !== first.totalResults || constituencies.size !== members.length ||
      constituencies.has(undefined) || constituencies.has(null) || members.length > SEATS) {
    throw new Error('The Commons roster was incomplete');
  }
  return {
    fetchedAt: new Date().toISOString(),
    members: members.map(member => ({
      id: member.id,
      name: member.nameDisplayAs,
      constituency: member.latestHouseMembership.membershipFrom,
      party: member.latestParty?.name ?? 'Unaffiliated',
      colour: member.latestParty?.backgroundColour,
      government: [0, 1].includes(member.latestParty?.governmentType)
    }))
  };
}

export async function getQuestions({ term = '', house = '', status = 'Answered', page = 0 } = {}) {
  const data = await getJson(QUESTIONS, '/api/writtenquestions/questions', {
    answeringBodies: 11,
    answered: status,
    expandMember: true,
    includeTotalResults: true,
    sessionStatus: 'Any',
    skip: page * QUESTION_PAGE_SIZE,
    take: QUESTION_PAGE_SIZE,
    ...(house && { house }),
    ...(term && { searchTerm: term })
  });
  if (!Array.isArray(data.results) || !Number.isInteger(data.totalResults)) {
    throw new Error('Parliament returned an incomplete list of questions');
  }
  return {
    fetchedAt: new Date().toISOString(),
    total: data.totalResults,
    items: data.results.map(({ value }) => ({
      id: value.id, uin: value.uin, heading: value.heading, house: value.house,
      dateTabled: value.dateTabled, question: value.questionText,
      asker: value.askingMember?.name, askerId: value.askingMemberId,
      answer: value.answerText, dateAnswered: value.dateAnswered,
      answerer: value.answeringMember?.name, answererId: value.answeringMemberId,
      holding: value.answerIsHolding, corrected: value.answerIsCorrection,
      withdrawn: value.isWithdrawn
    }))
  };
}

// Written Commons questions tabled since the start of the current Parliament.
export async function getParliamentQuestionCounts(memberIds, answeringBodies) {
  const start = '2024-07-05';
  const parameters = { house: 'Commons', answered: 'Any', includeTotalResults: true,
    sessionStatus: 'Any', tabledWhenFrom: start, take: 1, skip: 0,
    ...(answeringBodies && { answeringBodies }) };
  const counts = {};
  const getCountPage = async skip => {
    let error;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await getJson(QUESTIONS, '/api/writtenquestions/questions', { ...parameters, askingMemberId: skip }, 30000);
      } catch (caught) {
        error = caught;
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
    throw error;
  };
  for (let index = 0; index < memberIds.length; index += 12) {
    const ids = memberIds.slice(index, index + 12);
    const pages = await Promise.all(ids.map(id => getCountPage(id)));
    pages.forEach((page, pageIndex) => { counts[ids[pageIndex]] = page.totalResults ?? 0; });
  }
  return { fetchedAt: new Date().toISOString(), parliamentStart: start,
    total: Object.values(counts).reduce((sum, count) => sum + count, 0), counts };
}
