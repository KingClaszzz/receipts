import { useState } from 'react';
import { isAddress } from 'viem';
import { PRACTICE } from '../core/practice.ts';
import { navigate } from './App.tsx';
import { handover } from './data.ts';

/** Asks for a wallet and opens its cards. The address is handed over in memory, so it is never part of a link. */
export function Lookup({ id }: { id: string }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const open = (address: string) => {
    handover.address = address;
    navigate('/cards');
  };
  return (
    <form
      className="lookup"
      onSubmit={(e) => {
        e.preventDefault();
        const address = text.trim();
        if (isAddress(address, { strict: false })) open(address);
        else setBad(true);
      }}
    >
      <label htmlFor={id}>Wallet address</label>
      <div className="lookup-row">
        <input id={id} className="input" placeholder="0x…" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} aria-invalid={bad} aria-describedby={`${id}-say`} onChange={(e) => (setText(e.target.value), setBad(false))} />
        <button className="btn">See its cards</button>
      </div>
      <p id={`${id}-say`} className={bad ? 'bad' : 'small'} role={bad ? 'alert' : undefined}>
        {bad ? 'That is not a wallet address. It starts with 0x and has 42 characters.' : 'Your address stays in this tab. Everyone loads the same file, so the site cannot tell whom you look up.'}
      </p>
      <p className="small">
        Just looking?{' '}
        <button type="button" className="link" onClick={() => open(PRACTICE.address)}>
          Use the practice wallet
        </button>
      </p>
    </form>
  );
}
