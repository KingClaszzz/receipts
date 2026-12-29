// Launches with a lane on BSC testnet, bought by passes and attacked at the same time. Every step is a real transaction,
// and docs/rounds.json has them all.
//
//   npm run rounds                                       reads them back from the chain and checks them. No key needed
//   OPENFOUR_JSON=… TESTNET_KEY=0x… npm run rounds -- 4  makes four more. Costs about 0.005 testnet BNB each
//
// One round is one launch. Each of our passes buys from a wallet that has never sent a transaction. Around them a bot
// sends buys that the lane has to refuse, and when the lane is over it buys like anyone else. The passes are staged: we
// took them on practice seats, with secrets that only this script knew (npm run rounds -- passes 30, an hour before).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, decodeAbiParameters, decodeFunctionData, http, parseEventLogs, publicActions, type Address, type Hex } from 'viem';
import { generatePrivateKey, nonceManager, privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { coreAbi, laneAbi, refusal, toolsAbi, type Testnet } from '../src/core/openfour.ts';
import { commitmentOf, crowd, listTree, passesAbi, usePass } from '../src/core/pass.ts';
import { keyOf, PASSES, SEATS, SIGNER, testnetList } from '../src/core/practice.ts';
import { createLaunch, done, type Client, type OpenFour } from './lane.ts';

type Round = { token: Address; data: Address; buys: Hex[]; refused: Record<string, Hex[]>; after?: Hex };
const OUT = process.env.ROUNDS_JSON ?? 'docs/rounds.json';
const net: Testnet = JSON.parse(readFileSync(process.env.LANE_JSON ?? 'src/web/testnet.json', 'utf8'));
const rounds: Round[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const SECRETS = 'data/passes.json'; // never committed
const save = () => writeFileSync(OUT, JSON.stringify(rounds, null, 1) + '\n');
const transport = http(net.rpc, { retryCount: 5, batch: { batchSize: 20 } });
const client = createPublicClient({ chain: bscTestnet, transport });
const say = (what: string) => console.log(new Date().toISOString().slice(11, 19), what);
const connect = (key: Hex) => createWalletClient({ account: privateKeyToAccount(key, { nonceManager }), chain: bscTestnet, transport }).extend(publicActions) as Client;
/** In parts of ten, because the node is public. */
async function tens<T, R>(items: T[], work: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += 10) out.push(...(await Promise.all(items.slice(i, i + 10).map((item, j) => work(item, i + j)))));
  return out;
}

const more = Number(process.argv[2] ?? 0);
if (process.argv[2] === 'passes') await take(Number(process.argv[3] ?? 25));
else if (more) await play(more);
await check();
process.exit(process.exitCode ?? 0);

/** Passes whose secrets nobody else knows, on free practice seats. They rest for an hour before a round can use them. */
async function take(count: number) {
  const bot = connect(process.env.TESTNET_KEY as Hex);
  const wallets = testnetList(JSON.parse(readFileSync(`public/lists/${net.december}.json`, 'utf8')).wallets);
  const mine: Hex[] = existsSync(SECRETS) ? JSON.parse(readFileSync(SECRETS, 'utf8')) : [];
  const gasPrice = await client.getGasPrice();
  for (let i = SEATS - 1; i >= PASSES && count; i--) {
    const seat = connect(keyOf(i)), who = seat.account.address;
    if (await client.readContract({ address: net.passes, abi: passesAbi, functionName: 'taken', args: [BigInt(net.list), who] })) continue;
    const secret = generatePrivateKey(), args = [BigInt(net.list), commitmentOf(secret), listTree(wallets, who.toLowerCase()).path!] as const;
    const gas = ((await client.estimateContractGas({ address: net.passes, abi: passesAbi, functionName: 'take', args, account: who })) * 12n) / 10n;
    await done(bot, await bot.sendTransaction({ to: who, value: gas * gasPrice, gasPrice }));
    writeFileSync(SECRETS, JSON.stringify([...mine, secret])), mine.push(secret); // before it is sent, so that it cannot be lost
    await done(bot, await seat.writeContract({ address: net.passes, abi: passesAbi, functionName: 'take', args, gas, gasPrice }));
    say(`seat ${i} took a pass`), count--;
  }
}

async function play(count: number) {
  if (!process.env.OPENFOUR_JSON || !process.env.TESTNET_KEY) throw new Error('Set OPENFOUR_JSON and TESTNET_KEY. See the top of this file.');
  const openfour: OpenFour = JSON.parse(readFileSync(process.env.OPENFOUR_JSON, 'utf8')).addresses;
  const bot = connect(process.env.TESTNET_KEY as Hex);
  if ((await bot.getChainId()) !== bscTestnet.id) throw new Error('This only runs on BSC testnet.');
  const { all, rested } = await crowd(client, net.passes, net.list);
  const members = all.slice(0, rested), files = { wasm: 'public/zk/semaphore-16.wasm', zkey: 'public/zk/semaphore-16.zkey' };
  const secrets = (JSON.parse(readFileSync(SECRETS, 'utf8')) as Hex[]).filter((secret) => members.includes(commitmentOf(secret)));
  const gasPrice = await client.getGasPrice(), limit = BigInt(net.maxPerPass);

  for (let n = 0; n < count; n++) {
    const name = `Receipts round ${rounds.length + 1}`;
    const token = await createLaunch(bot, openfour, net as unknown as Parameters<typeof createLaunch>[2], { list: net.list, laneSeconds: 600, maxPerPass: limit, minCrowd: 10, name, symbol: `ROUND${rounds.length + 1}` }, SIGNER);
    const t = await client.readContract({ address: net.core, abi: coreAbi, functionName: 'tokens', args: [token] });
    const trade = t[12], round: Round = { token, data: t[15], buys: [], refused: {} };
    rounds.push(round), save(), say(`${name}: ${token}`);
    const opensAt = Number(await client.readContract({ address: trade, abi: laneAbi, functionName: 'opensAt' }));
    const show = (pass: number, who: Address, where = token) => usePass(secrets[pass], members, where, who, files);

    // Which pass goes with which wallet and which amount is up to chance, as it would be with real buyers.
    const order = secrets.map((_, i) => [Math.random(), i]).sort(([a], [b]) => a - b).map(([, i]) => i);
    const buyers = [];
    for (const pass of order) {
      const wallet = connect(generatePrivateKey());
      buyers.push({ pass, wallet, amount: BigInt(200_000 + Math.floor(Math.random() * 400_000)) * 10n ** 18n, proof: await show(pass, wallet.account.address) });
    }
    say(`${buyers.length} proofs made`);

    /** Buys that have to fail. The lane says why before they are sent, because this Core gives every refusal the same name. */
    const attack = async (tries: { proof: Hex; amount?: bigint }[]) => {
      const sent = [];
      for (const { proof, amount = 10n ** 23n } of tries) {
        const why = await refusal(client, trade, token, bot.account.address, amount, proof);
        if (!why) throw new Error('The lane would let in a buy that it has to refuse.');
        const value = 10n ** 14n;
        sent.push({ why: why.errorName, hash: await bot.writeContract({ address: net.core, abi: coreAbi, functionName: 'buy', args: [token, amount, value, 0n, proof], value, gas: 900_000n, gasPrice }) });
      }
      for (const { why, hash } of sent) {
        if ((await client.waitForTransactionReceipt({ hash })).status !== 'reverted') throw new Error(`${hash} should have failed`);
        (round.refused[why] ??= []).push(hash), save();
      }
    };
    await attack(Array(10).fill({ proof: '0x' }));
    await attack(buyers.slice(0, 5)
      .map(({ proof }) => ({ proof }))); // copied from a buyer before that buyer's own transaction is in a block
    const mine = [];
    for (let i = 0; i < 5; i++) mine.push({ proof: await show(i, bot.account.address, net.token) }); // a real pass, shown for another launch
    await attack(mine);
    const big = [];
    for (let i = 0; i < 5; i++) big.push({ proof: await show(i, bot.account.address), amount: limit + 1n });
    await attack(big);
    say('25 buys refused');

    const { result } = await client.simulateContract({ address: net.tools, abi: toolsAbi, functionName: 'estimateBuy', args: [token, buyers[0].wallet.account.address, 10n ** 24n, 0n, buyers[0].proof] });
    const value = result.userPays, gas = 1_150_000n; // Core sends back what it does not need
    await tens(buyers, async ({ wallet }) => done(bot, await bot.sendTransaction({ to: wallet.account.address, value: value + gas * gasPrice, gasPrice })));
    await tens(buyers, async ({ wallet, amount, proof }) => {
      const hash = await wallet.writeContract({ address: net.core, abi: coreAbi, functionName: 'buy', args: [token, amount, value, 0n, proof], value, gas, gasPrice });
      await done(bot, hash);
      round.buys.push(hash), save();
    });
    say(`${buyers.length} passes bought`);

    const again = [];
    for (let i = 0; i < 10; i++) again.push({ proof: await show(i, bot.account.address) });
    await attack(again);
    say('10 used passes refused');

    while (Number((await client.getBlock()).timestamp) < opensAt) await new Promise((r) => setTimeout(r, 5000));
    const amount = 10n ** 23n;
    round.after = await bot.writeContract({ address: net.core, abi: coreAbi, functionName: 'buy', args: [token, amount, value, 0n, '0x'], value, gas: 1_150_000n, gasPrice });
    await done(bot, round.after), save(), say('the lane is over, and the bot bought');
  }
}

/** Reads everything in docs/rounds.json back from the chain. */
async function check() {
  const wrong: string[] = [], numbers = new Set<bigint>(), crowds: number[] = [], wallets = new Set<string>();
  const expect = (ok: boolean, what: string) => void (ok || wrong.push(what));
  let bought = 0, refused = 0;
  for (const { token, data, buys, refused: no, after } of rounds) {
    await tens(buys, async (hash) => {
      const [tx, receipt] = await Promise.all([client.getTransaction({ hash }), client.getTransactionReceipt({ hash })]);
      const { functionName, args } = decodeFunctionData({ abi: coreAbi, data: tx.input });
      const [used] = parseEventLogs({ abi: laneAbi, eventName: 'PassUsed', logs: receipt.logs });
      expect(receipt.status === 'success' && tx.to?.toLowerCase() === net.core.toLowerCase() && functionName === 'buy' && args[0] === token, `${hash} is not a buy of ${token}`);
      expect(tx.nonce === 0, `${hash} is not the first transaction of its wallet`);
      expect(used?.address.toLowerCase() === data.toLowerCase(), `${hash} used no pass`);
      const [root] = decodeAbiParameters([{ type: 'uint256' }], args![4] as Hex);
      crowds.push(Number((await client.readContract({ address: net.passes, abi: passesAbi, functionName: 'snapshots', args: [BigInt(net.list), root] }))[0]));
      numbers.add(used.args.nullifier), wallets.add(tx.from), bought++;
    });
    await tens(Object.values(no).flat(), async (hash) => {
      const [tx, receipt] = await Promise.all([client.getTransaction({ hash }), client.getTransactionReceipt({ hash })]);
      expect(receipt.status === 'reverted' && decodeFunctionData({ abi: coreAbi, data: tx.input }).args![0] === token, `${hash} was not refused`);
      refused++;
    });
    expect(Number(await client.readContract({ address: data, abi: laneAbi, functionName: 'passBuys' })) === buys.length, `${token} counts another number of buys`);
    if (after) expect((await client.getTransactionReceipt({ hash: after })).status === 'success', `${after} failed`);
  }
  expect(numbers.size === bought, 'two buys left the same number');
  const by = Object.entries(rounds.flatMap((r) => Object.entries(r.refused)).reduce<Record<string, number>>((all, [why, hashes]) => ({ ...all, [why]: (all[why] ?? 0) + hashes.length }), {}));
  console.log(`${rounds.length} launches, ${bought} buys with a pass from ${wallets.size} new wallets, ${refused} buys refused (${by.map(([why, n]) => `${why} ${n}`).join(', ')}).`);
  // The secrets of the first practice passes are public, so anyone can rule those out.
  console.log(`They left ${numbers.size} different numbers on the chain. Each buy could be any of ${Math.min(...crowds) - PASSES} passes or more, not counting the ${PASSES} whose secrets are public.`);
  console.log(wrong.length ? wrong.join('\n') : 'Everything checks out.');
  if (wrong.length) process.exitCode = 1;
}
