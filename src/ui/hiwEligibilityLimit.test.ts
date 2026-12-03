import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STRINGS } from './strings';

// How it works states how much of each trial's eligibility criteria the AI
// sees. The number that matters is the server's cut in functions/src/prompt.ts,
// not the browser's: the page said 1,200 (the browser's slice) while the AI got
// 900 (found 2026-11-11 while preparing the page text for review).
const prompt = readFileSync(join(__dirname, '../../functions/src/prompt.ts'), 'utf8');
const match = prompt.match(/ELIGIBILITY CRITERIA \(excerpt\): \$\{candidate\.eligibilityCriteria\.slice\(0, (\d+)\)/);

describe('How it works: eligibility excerpt length', () => {
  it('finds the limit in the prompt', () => {
    expect(match).not.toBeNull();
  });

  const limit = Number(match?.[1]);

  it('English states the limit the AI actually receives', () => {
    expect(STRINGS.en.hiwModelBody).toContain(`up to ${limit.toLocaleString('en-US')} characters`);
  });

  it('Spanish states the limit the AI actually receives', () => {
    expect(STRINGS.es.hiwModelBody).toContain(`hasta ${limit.toLocaleString('de-DE')} caracteres`);
  });
});
