// How many listed wallets could the site's host tell apart by the files that one visit loaded? For the site as it was
// until 28 December: records in 256 files by the first two characters of the address, and the lists of the first two
// cards. Now there is one file for everybody.   node scripts/leak.ts
import { readFileSync } from 'node:fs';
import type { Records } from '../src/web/data.ts';
import { LISTS } from './store.ts';

const { wallets }: Records = JSON.parse(readFileSync(`${LISTS}/records.json`, 'utf8'));
const listed = wallets.filter(([, , on]) => on.length);
const crowd = Map.groupBy(listed, ([wallet, , on]) => `${wallet.slice(2, 4)} ${JSON.stringify(on.slice(0, 2))}`);
const alone = [...crowd.values()].filter((same) => same.length === 1).flat();
const steady = (some: Records['wallets']) => some.filter(([, , on]) => on.some(([claim, token]) => claim === 'steady' && token === undefined)).length;
console.log(`Before: ${alone.length} of ${listed.length} listed wallets loaded files that no other listed wallet would, ${steady(alone)} of ${steady(listed)} with steady hands. Now: none.`);
