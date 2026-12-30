# Working on Receipts

Receipts turns a wallet's month on Four.meme into cards that others can check without learning which wallet it was, and
lets the same record open the first minutes of an OpenFour launch. Read `README.md` for what it does and why, and
`DESIGN.md` before you touch a page.

## Layout

| Path | What it is |
| --- | --- |
| `src/core/` | Everything the builder, the prover and the checker must agree on. No browser or Node APIs |
| `src/core/claims.ts` | The rules that decide who is on a list. A changed rule changes every root |
| `src/core/sources.ts` | Which contracts and events are read, and how a log becomes a trade |
| `src/core/record.ts`, `season.ts` | A wallet's positions, and the lists of one month |
| `src/core/tree.ts` | Leaf order, node hash and root of a card list. Must match the circuit |
| `src/core/card.ts`, `prove.ts`, `verify.ts` | The signed text and the link, making a card, checking one |
| `src/core/pass.ts`, `openfour.ts` | Passes and their proof, and what the lane needs from OpenFour's Core |
| `src/core/posts.ts` | How many wallets a fact fits when somebody posts it |
| `src/core/words.ts` | Reads a post in English or Chinese and counts the wallets it fits. What it cannot read goes into `unread`, and `/post` says so. Made for `/post` |
| `src/core/answer.ts` | What a group asked for, and why a card does not answer it |
| `src/core/practice.ts` | The practice wallet, and on testnet the practice seats, the signer and the purse for guests. Their keys are public on purpose |
| `src/core/circuit.json`, `key.json` | The compiled circuit and its checking key. Committed, so everybody has the same |
| `circuit/` | The Noir circuit: signature, address from the key, Merkle path |
| `contracts/src/` | `Passes`, the two lane modules, the validator, and OpenFour's interfaces |
| `scripts/` | Collecting, building lists, auditing, deploying, and attacking the lane |
| `src/web/` | The site. `tokens.css` holds every colour and size, `gem.ts` the stones, `Slab.tsx` the cards |
| `src/web/Start.tsx` | The part of `/launch` that shows who had a head start in a launch, from `starts.json` or from testnet |
| `src/web/Rounds.tsx` | The table of test rounds on `/testnet`, from `docs/rounds.json` |
| `src/web/testnet.ts`, `wallet.ts`, `guest.ts` | Everything on `/testnet` that sends a transaction, the visitor's wallet app, and the guest account for visitors without one |
| `api/` | Two functions that store a sealed card for a short link and fill in its preview |
| `public/lists/` | The published lists, with `records.json` for wallets and `starts.json` for launches. Whoever looks something up loads the whole file. Made by `npm run lists`, never edited by hand |
| `docs/rounds.json` | Every transaction of the test rounds. Written by `scripts/rounds.ts`, never edited by hand |
| `public/example.txt`, `samples.txt` | The example card and six practice cards for `/groups`. Also made by `npm run lists` |
| `public/zk/` | Setup points and the Semaphore files, so that no other host is asked for them |

## Commands

```
npm run dev                    # the site
npm run build                  # type check and build
npm run contracts              # compile the contracts. Needed once before the tests
npm test                       # rules, tree, real proofs, cheating with cards, passes. About a minute
npm run test:openfour          # the lane against OpenFour's testnet contracts, on a local fork
npm run test:mainnet           # the lane inside OpenFour's mainnet Core, on a local copy of BNB Smart Chain
npm run attack                 # every way we know to get past the lane, against OpenFour's live Core. Read only
npm run overlay                # src/web/lane.json: the practice launch those calls carry along. Needs the local copy

npm run collect                # the month's events. With a root: only the blocks of that list
npm run holding                # the balances behind every buy
npm run lists                  # lists, records, the example card and the six samples
npm run audit                  # 25 random buys against the chain. With a root: rebuild that list
npm run check -- <link>        # check a card in the terminal
node scripts/leak.ts           # what the host could tell before all visitors loaded the same file
npm run rounds                 # read every transaction of the test rounds back from BSC testnet. Needs no key

npm run compile                # the circuit, after a change in circuit/
npm run deploy                 # src/web/testnet.json: our lane on BSC testnet, for /testnet. Costs testnet BNB
```

## Rules

- **The wallet stays in the tab.** The address, the public key and the signature never leave `prove()`. Never log them,
  store them, or put them in a request, a URL or an error message.
- **Same requests for everybody.** Until a card is stored, the site must ask for the same files whichever wallet a visitor
  looks up. No file per wallet, per prefix or per picked card: the host can tell people apart by them.
- **No other host.** Making and checking a card talks to this site only. The Content-Security-Policy in `vercel.json`
  enforces it. The exceptions are the two BSC nodes in `src/web/lane.json` and
  `src/web/testnet.json`, for `/launch` and `/testnet`. A test compares them.
- **Never invent data.** Lists and numbers come from chain events and balances. Anything staged says so where people see
  it. A number in the README or the whitepaper (`src/web/Paper.tsx`) has a command next to it that prints it.
- **Published lists stay.** Cards made with an earlier cut have to keep checking out, so do not delete
  `public/lists/<root>.json`.
- A change to `claims.ts`, `tree.ts`, the circuit or the signed text in `card.ts` breaks older cards. Do not make one
  after the site is public. If you must, give the card a new version.
- A change to `contracts/src` needs `npm test`, `npm run test:openfour`, `npm run test:mainnet` and a new `npm run overlay`.
- No keys in the repository or in the site's environment. The only setting is the id of the Blob store, which Vercel adds
  when the store is connected.
- Scripts run in Node without a build step, so only TypeScript that can be erased: no enums, no parameter properties.
- Never write to BNB Smart Chain mainnet. On OpenFour, write only to a Registry that you own.
- Read public nodes gently. The limits each one gave us are in `scripts/collect.ts`.
- Plain English everywhere people read. LF line endings. The smallest change that does the whole job.
