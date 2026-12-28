// A stand-in for a wallet app, for visitors who have none: two throwaway accounts that live in this browser, filled with
// test BNB from a purse whose key is public. It speaks like a wallet app does, and only ever to BSC testnet.
import { createPublicClient, createWalletClient, http, parseEther, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { PURSE } from '../core/practice.ts';
import testnet from './testnet.json';

export type Provider = { request(args: { method: string; params?: unknown[] }): Promise<unknown>; on?(event: string, then: () => void): void; removeListener?(event: string, then: () => void): void };
type Guest = { keys: Hex[]; at: number; on: boolean };

const KEY = 'receipts-guest';
/** The page listens to this, because a wallet app would say it when the visitor switches accounts. */
export const CHANGED = 'receipts-guest-changed';
const read = (): Guest | null => JSON.parse(localStorage.getItem(KEY) ?? 'null');
const write = (guest: Guest) => (localStorage.setItem(KEY, JSON.stringify(guest)), dispatchEvent(new Event(CHANGED)));

const chain = { chain: bscTestnet, transport: http(testnet.rpc, { retryCount: 5 }) };
const client = createPublicClient(chain);
const GIFT = parseEther('0.001'), LOW = parseEther('0.0006'); // creating a launch costs 0.0004, everything else less

/** Sends test BNB from the purse. Two visitors may ask at the same moment, and then one of them has to ask again. */
async function fill(key: Hex) {
  const { address } = privateKeyToAccount(key);
  if ((await client.getBalance({ address })) >= LOW) return;
  if ((await client.getBalance({ address: PURSE.address })) < (GIFT * 11n) / 10n) throw new Error('The purse for guests is empty. Connect a wallet with test BNB instead.');
  for (let i = 1; ; i++)
    try {
      await client.waitForTransactionReceipt({ hash: await createWalletClient({ account: PURSE, ...chain }).sendTransaction({ to: address, value: GIFT }), confirmations: 2, timeout: 30_000 });
      return;
    } catch (e) {
      if (i === 4) throw e;
      await new Promise((done) => setTimeout(done, 1000 + Math.random() * 3000));
    }
}

/** The accounts stay in this browser, so that a pass taken now can be used in an hour. */
export async function openGuest() {
  const guest = read() ?? { keys: [generatePrivateKey(), generatePrivateKey()], at: 0, on: false };
  await fill(guest.keys[guest.at]);
  write({ ...guest, on: true });
}
export async function switchGuest() {
  const guest = read()!, at = 1 - guest.at;
  await fill(guest.keys[at]);
  write({ ...guest, at });
}
export const leaveGuest = () => write({ ...read()!, on: false });

/** The guest account, when the visitor is using it. */
export function guest(): Provider | undefined {
  const now = read();
  if (!now?.on) return;
  const me = privateKeyToAccount(now.keys[now.at]);
  return {
    async request({ method, params = [] }) {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [me.address];
      if (method === 'eth_chainId') return '0x61';
      // The first account signs for the pass, so that a guest who comes back as the second one finds the same pass.
      if (method === 'personal_sign') return privateKeyToAccount(now.keys[0]).signMessage({ message: { raw: params[0] as Hex } });
      if (method !== 'eth_sendTransaction') return client.request({ method, params } as never);
      const { to, data, value, gas } = params[0] as { to: Hex; data?: Hex; value?: Hex; gas?: Hex };
      return createWalletClient({ account: me, ...chain }).sendTransaction({ to, data, value: value && BigInt(value), gas: gas && BigInt(gas) });
    },
  };
}
