import { rename, writeFile } from 'node:fs/promises';
import { getCommons, getQuestions } from '../dist/parliament.mjs';

const [commons, questions] = await Promise.all([getCommons(), getQuestions()]);
const target = new URL('../dist/snapshot.json', import.meta.url);
const temporary = new URL('../dist/snapshot.json.tmp', import.meta.url);
await writeFile(temporary, JSON.stringify({ commons, questions }) + '\n');
await rename(temporary, target);
console.log(`Saved ${commons.members.length} Commons members and ${questions.items.length} written answers.`);
