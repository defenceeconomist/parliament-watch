import { rename, writeFile } from 'node:fs/promises';
import { getCommons, getQuestions, getParliamentQuestionCounts } from '../dist/parliament.mjs';

const [commons, questions] = await Promise.all([getCommons(), getQuestions()]);
const memberIds = commons.members.map(member => member.id);
const [allCounts, defenceCounts] = await Promise.all([
  getParliamentQuestionCounts(memberIds), getParliamentQuestionCounts(memberIds, 11)
]);
const questionStats = {
  fetchedAt: new Date().toISOString(), parliamentStart: allCounts.parliamentStart,
  total: allCounts.total, counts: allCounts.counts,
  defenceTotal: defenceCounts.total, defenceCounts: defenceCounts.counts
};
const target = new URL('../dist/snapshot.json', import.meta.url);
const temporary = new URL('../dist/snapshot.json.tmp', import.meta.url);
await writeFile(temporary, JSON.stringify({ commons, questions, questionStats }) + '\n');
await rename(temporary, target);
console.log(`Saved ${commons.members.length} Commons members, ${questions.items.length} written answers, and question counts for ${questionStats.total} Commons questions.`);
