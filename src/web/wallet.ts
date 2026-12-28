// The visitor's wallet: their own wallet app, or a guest account on /testnet.
import { useEffect, useState } from 'react';
import { createWalletClient, custom, type Address, type PublicClient } from 'viem';
import { bscTestnet } from 'viem/chains';
import { CHANGED, guest, type Provider } from './guest.ts';
import testnet from './testnet.json';

export const provider = () => (window as { ethereum?: Provider }).ethereum;
/** What signs and sends on testnet. */
const wallet = () => guest() ?? provider();
/** A wallet app asks its owner first. A guest account does not. */
export const asks = (todo: string) => (guest() ? `Your guest account will ${todo}.` : `Your wallet asks you to ${todo}.`);
export const NO_WALLET = 'There is no wallet in this browser. Open this page where your wallet app is.';

/** Sends through the wallet app, which shows every transaction to its owner first. */
export const sender = (account: Address) => createWalletClient({ account, chain: bscTestnet, transport: custom(wallet()!) });

const CHAIN = '0x61';
/** Asks for an account, and for BSC testnet. Wallets that do not know the network are told where it is. */
export async function connect(net: { rpc: string; explorer: string }): Promise<Address> {
  const app = wallet();
  if (!app) throw new Error(NO_WALLET);
  const [account] = (await app.request({ method: 'eth_requestAccounts' })) as Address[];
  if ((await app.request({ method: 'eth_chainId' })) !== CHAIN)
    await app.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN }] }).catch(async (e: { code?: number }) => {
      if (e.code === 4001) throw e;
      await app.request({ method: 'wallet_addEthereumChain', params: [{ chainId: CHAIN, chainName: 'BNB Smart Chain Testnet', nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 }, rpcUrls: [net.rpc], blockExplorerUrls: [net.explorer] }] });
    });
  return account;
}

/** The account the wallet app is on. It changes when the visitor switches, which they do here on purpose. */
export function useWallet(client: PublicClient) {
  const [address, setAddress] = useState<Address>();
  const [balance, setBalance] = useState<bigint>();
  const look = async () => {
    const [account] = ((await wallet()?.request({ method: 'eth_accounts' })) ?? []) as Address[];
    setAddress(account);
    setBalance(account && (await client.getBalance({ address: account }).catch(() => undefined)));
  };
  useEffect(() => {
    const app = provider(), on = () => void look();
    on();
    app?.on?.('accountsChanged', on);
    addEventListener(CHANGED, on);
    return () => (app?.removeListener?.('accountsChanged', on), removeEventListener(CHANGED, on));
  }, []);
  return { address, balance, look };
}

/** What went wrong, in words for the person whose wallet it is. */
export function trouble(e: unknown): string {
  const text = e instanceof Error ? `${e.name} ${e.message}` : String((e as { message?: string })?.message ?? e);
  if ((e as { code?: number })?.code === 4001 || /user rejected|user denied|rejected the request/i.test(text)) return 'You declined in your wallet. Nothing was sent.';
  if (/insufficient funds|exceeds the balance|exceeds balance/i.test(text)) return 'This wallet has too little test BNB for that. Get some from the faucet and try again.';
  if (/txpool is full/i.test(text)) return `The node behind your wallet app takes no transactions right now. Set its address for BSC testnet to ${testnet.rpc}, or try again later.`;
  return (e as { shortMessage?: string })?.shortMessage ?? (e instanceof Error ? e.message.split('\n')[0] : 'Something went wrong. Try again.');
}
