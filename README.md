# Receipts

[![test](https://github.com/KingClaszzz/receipts/actions/workflows/test.yml/badge.svg)](https://github.com/KingClaszzz/receipts/actions/workflows/test.yml)

**Show the card, not the wallet.**

Receipts turns a wallet's month on Four.meme into cards that anyone can check, without showing which wallet it was. The
same record can open the first minutes of an OpenFour launch to wallets that hold what they buy, and the launch never
learns who they are.

![The landing page: a field for a wallet address, and a rack of graded cards for December 2026](docs/cards.png)

An entry for the Four.meme track of the BNB Chain Privacy Hackathon. It is not affiliated with Four.meme or OpenFour.

## Try it

No wallet and no funds are needed for any of this.

1. **Check a card.** On `/check`, press *Check the example* and then *Check a forged copy*. The copy has another name
   written on it, and the proof notices.
2. **Make a card.** On `/cards`, press *Use the practice wallet*, pick a card and press *Seal the practice card*. The
   proof is made in your own tab, in about five seconds on a laptop. Further down, the page counts how many wallets a
   post about the same trades would point at, and how far several cards together narrow the crowd.
3. **Let people into a group.** On `/groups`, press *Try it with six sample cards*. Two can come in. The page says why
   the other four cannot.
4. **Attack the lane.** On `/launch`, send a bot, a regular, a copied proof and a used pass to the door of a practice
   launch. The answers come from the Core that OpenFour runs on BNB Smart Chain mainnet, through
   [read-only calls that carry our contracts along](#the-door-on-launch).
5. **Plan a lane.** Further down on `/launch`, set the length, the limit and the smallest crowd, see what December says
   about them, and press *Try these rules in OpenFour's Core*.

The whitepaper is a page of the site too, on `/paper`: the design, the attacks, the measurements and the limits in one
piece. It prints.

### Where to look

| Question | Where |
| --- | --- |
| What is private, from whom, and what is not | [What stays private](#what-stays-private-who-can-still-see-it-and-how-others-check-the-rules), [Threat model](#threat-model) |
| How it fits OpenFour and BNB Chain | [The lane on OpenFour](#the-lane-on-openfour), and [a page for OpenFour's reviewers](docs/OPENFOUR.md) |
| What answers each theme of the track | [The four themes](#the-four-themes-of-the-track) |
| What is new | [Prior work, and what is new here](#prior-work-and-what-is-new-here) |
| Does it work, and how do I check | [Tests and results](#tests-and-results), [Rebuild a list yourself](#rebuild-a-list-yourself) |
| What is staged, missing or risky | [What is real and what is staged](#what-is-real-and-what-is-staged), [Limits](#limits), [Misuse](#misuse) |

## The four themes of the track

| The track asks for | What Receipts does | Page |
| --- | --- | --- |
| Tools that leak less about a trader | Counts how many wallets a post points at, and offers a card that points at a crowd | `/cards` |
| Groups that check who may join without linking a wallet to a person | A link that asks for one card, and a page that checks all answers at once | `/groups` |
| Fair launches with rules that anyone can audit | A lane for regulars. Its rules are stored in the launch, and its list can be rebuilt from the chain | `/launch` |
| Showing one part of a record and not the rest | Six separate cards, and a count of how far several of them narrow the crowd | `/cards` |

## The problem, and who has it

**Traders** are judged on their record, and there are two ways to show it. A screenshot of a profit can be made in a
minute, so nobody believes it. A wallet address cannot be faked, but it shows every buy you ever made, what you still
hold, and what you buy next.

Leaving the address out does not help. Trades are public, so "2.31x on CAT" can be looked up. Of the 20,997 trades of
December that ended with a profit, 11,083 (52.8%) are the only one of their launch with that result to two decimals. Of
the 1,915 that at least doubled, it is 1,772 (92.5%).

| In a post | Could be | On a card | Could be |
| --- | --- | --- | --- |
| "Held 5 of 7 for an hour" | 12 wallets | Steady hands | 288 wallets |
| "Held CAT for a day" | 11 wallets | Diamond hands | 1,250 wallets |
| "Held CAT until it graduated" | 76 wallets | Graduate | 1,909 wallets |
| "Buyer #41 of CAT" | 1 wallet | Early bird | 1,655 wallets |
| "Up on CAT, FROG and DOG" | 2 wallets | Hat trick | 1,282 wallets |
| "2.31x on CAT" | 1 wallet | Doubler | 646 wallets |

The words are examples. The number is for the wallet in the middle of each list, naming the launch that most others share.

**Groups** that only want real holders ask members to connect a wallet to a bot, and the bot learns which account owns
what.

**Launch creators** want the first minutes to go to people who stay. Today they can hold an open race, which bots win, or
publish a list of addresses.

We read every Four.meme trade of December 2026 to see what a useful answer looks like. The numbers are cut at block
141,628,000, on 26 December.

| | |
| --- | --- |
| Launches | 68,803. Only 3,579 had a real buy from somebody other than the creator, and 64 graduated |
| Real buys | 66,047, by 15,574 wallets |
| Still held ten minutes later | 30.5% |
| Still held an hour later | 19.0% |
| Still held a day later | 3.2% |

Then we judged wallets on the first 13 days and looked at what they bought afterwards:

| Judged on the first 13 days | Later buys gone within ten minutes | Of those made in the first two minutes of a launch |
| --- | --- | --- |
| Took profit on three launches or more | 88.5% (424 wallets) | 95.1% |
| Everyone | 70.4% (10,673 wallets) | 84.7% |
| Steady hands: held most of their launches for an hour | 19.3% (94 wallets) | 54.6% |

Past winners are the first to sell to you. Past holders are the ones who stay. So a card can show a win, but only
patience opens the lane. `npm run lists` prints every number in this section.

## What stays private, who can still see it, and how others check the rules

| | People you show it to | This site | Anyone reading the chain |
| --- | --- | --- | --- |
| Which wallet is yours | No | No. It sees which of 256 record files you opened | No |
| What the card says | Yes | Yes, if you use the short link | No, a card is not a transaction |
| Your internet address | No | Yes, like any site | No, but the node behind your wallet app sees it |
| That you took a launch pass | Yes | Yes | Yes, taking a pass is a public transaction |
| Which pass bought a launch | No | No | No, only that one of them did |

How others check it:

- **A card:** the proof is checked in the reader's browser, or [in a terminal](#check-a-card-without-our-site). No server
  is asked whether it is real.
- **A list:** the rules are one file, [`src/core/claims.ts`](src/core/claims.ts). A list is named after the Merkle root
  of its wallets *and* its rule, so the same wallets cannot be passed off as the answer to another question. Anyone can
  [rebuild a list](#rebuild-a-list-yourself) from chain data and compare the root.
- **The lane:** two contracts that OpenFour's Core calls on every buy, with no owner and no settings to change later.
- **The site:** its Content-Security-Policy lets it talk to itself and to one public BSC node. Your browser enforces
  that.

## How it works

![Public trades become lists. A card is proved in the browser and checked by anyone. A pass is taken in public and used from a new wallet to buy in an OpenFour launch](docs/how-it-works.png)

**Lists.** A collector reads the public events of Four.meme's TokenManager2 and of OpenFour Core on BNB Smart Chain, and
then the balance behind every buy ten minutes, an hour and a day later. Balances matter: many people sell through a
trading bot's contract, and the sale event then names the bot. Nobody signs up. A wallet is on a list because of what it
did before this tool existed.

| Card | True for wallets that | Wallets |
| --- | --- | --- |
| Steady hands | bought three launches or more and still held most of them an hour later | 288 |
| Diamond hands | held a launch for a full day | 1,250 |
| Graduate | still held a launch when it graduated | 1,909 |
| Early bird | were among the first 100 to buy a launch that graduated | 1,655 |
| Hat trick | took profit on three launches or more | 1,282 |
| Doubler | at least doubled their money on a launch | 646 |

41 graduated launches also have cards of their own, for example for the 231 wallets that still held CCB when it
graduated. No list is made for fewer than 10 wallets. Contracts are left out, because they cannot sign, and so are 2,330
wallets that bought exactly the same launches as another one, because they would make the crowd look bigger than it is.

**Cards, for people.** The wallet signs one line of text that names the list and the card. A
[Noir](circuit/src/main.nr) circuit (UltraHonk, 62,696 gates) checks the signature, derives the address from the public
key and shows that this address is on the list. The address, the key and the signature are private inputs and never leave
the tab. No transaction, no gas.

**Passes, for launches.** A wallet on the list takes one pass from [`Passes.sol`](contracts/src/Passes.sol), in public.
After an hour any other wallet can prove "I hold one of these passes" with a Semaphore proof made for its own address and
for one launch. A pass works once for each launch, and its uses cannot be matched across launches.

**Groups.** `/groups` makes a link that asks members for one card, with the group's name on the label. The request is the
link itself. Nothing is stored. The organiser pastes the links that came back, and the browser checks every proof, whether
the card is the one that was asked for, whether it was made for this group, and whether a name is there twice.

## The lane on OpenFour

The lane is OpenFour's standard bonding launch with one module swapped and one added. OpenFour's Core is not changed.

| Contract | Slot | What it does |
| --- | --- | --- |
| [`LaneTradeModule`](contracts/src/LaneTradeModule.sol) | Trade | While the lane is open, `evaluate` reads a 320-byte proof from the last argument of `buy`. A good pass may buy up to a limit. Anything else is refused with a reason. Selling is never restricted |
| [`LaneDataModule`](contracts/src/LaneDataModule.sol) | Custom data | Marks the pass as used in the same transaction |
| [`LanePresetValidator`](contracts/src/LanePresetValidator.sol) | Validator | Refuses a launch whose settings would let a few passes buy the whole sale |
| [`Passes`](contracts/src/Passes.sol) | None | Stands alone. Any other contract can use it too |

A creator sets five values: the `Passes` contract, the list, the length of the lane, the most tokens one pass can buy,
and the smallest crowd a buyer must be hidden among (never below 10). The modules describe these through
`IOpenFourModuleSchema`, so a launch form that reads schemas can show them without extra code. The creator's own first buy
needs a pass as well.

The lane is closed to strangers and not merely cheaper for regulars, because OpenFour caps what a module can add to the
fee at 10%, and a module cannot waive the anti-sniper surcharge.

In OpenFour's mainnet Core, on a local copy, a buy with a pass used 801,596 gas and one after the lane 517,048. At 0.05
gwei that is 0.00004 BNB against 0.00003.

### The door on /launch

![Four tries at the door. A bot is refused, a regular is let in, a copied proof and a used pass are refused](docs/launch.png)

Only OpenFour can register a module on its mainnet Registry, and it has not registered ours. But a node lets a read-only
call bring changes to code and storage with it, which last for that one call. Geth calls this a state override.
[`npm run overlay`](scripts/overlay.ts) builds a practice launch on a local copy of BNB Smart Chain, looks up every
contract and storage slot that a buy reads, and writes what is different from the real chain into
[`src/web/lane.json`](src/web/lane.json). That is our contracts, the parts of the new launch, and the entries in
OpenFour's storage that say it exists.

Everything else is OpenFour's own code at the moment you press the button. So the answer is what Core would do if the
preset were registered. No such launch exists, and nothing is sent or bought. This makes 140 tries of that kind, from
your own machine:

```
npm ci && npm run attack
```

The planner under the door uses the same calls. It puts your three numbers into the storage of the practice launch and
asks Core about four buys: a regular at the limit, one token more, a wallet without a pass, and that wallet after the
lane. Beside it stands what the lane's length means in December: 38,816 real buys came in the first five minutes of a
launch, and 81% of them were gone ten minutes later.

### Test it on OpenFour

This runs our contracts against OpenFour's deployed testnet Core, Registry and modules, on a fork on your own machine.
You need the `developer/fork-deploy` folder of [OpenFour's developer kit](https://openfour.dev).

```
npm ci && npm --prefix contracts ci && npm run contracts

# 1. a local fork of BSC testnet
cd contracts && FORK=https://bsc-testnet.rpc.sentio.xyz npx hardhat node --port 8546

# 2. OpenFour's own script, pointed at the fork. The key is Hardhat's public test key 0
cd developer/fork-deploy && npm install
RPC_URL=http://127.0.0.1:8546 DEPLOYER_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  node -r <this repo>/contracts/scripts/instant.cjs fork-from-chain.js

# 3. the tests
FORK_JSON=<kit>/developer/fork-deploy/out/fork-deployment.json npm run test:openfour
```

A second test needs no kit. It copies BNB Smart Chain to your machine and puts the lane into the Core that OpenFour runs
there today. All 288 wallets with steady hands take a pass, new wallets buy, and bots try to. On the real chain only
OpenFour can register a module, so the copy acts as the owner of its Registry. Nothing is sent to the real chain.

```
cd contracts && FORK=https://bsc.rpc.sentio.xyz CHAIN=56 npx hardhat node --port 8546
npm run test:mainnet
```

## Check it yourself

### Check a card without our site

```
npm run check -- <link>
```

It prints whether the proof is valid, which list it is for and what the maker typed, and it reads the list from your own
copy of this repository. The same few lines work in a bot:

```ts
import { unpack } from './src/core/card.ts';
import { verify } from './src/core/verify.ts';

const card = unpack(text);  // the part of a long link after the #
await verify(card);         // true or false
card.root;                  // the list. Compare it with the one you asked for
card.note;                  // the name and the group they typed
```

### Rebuild a list yourself

A quick check takes about a minute. It picks 25 random buys from the published records and reads the balances behind them
from the chain again:

```
npm ci
npm run audit
```

A full rebuild starts from nothing but public nodes and compares every wallet. For December it took us about 45 minutes
to fetch the events and half an hour to read the balances.

```
npm run collect -- <root>   # the blocks this list was made from. The root is on the check page and in public/lists
npm run holding             # the balances behind the buys
npm run audit -- <root>     # prints both roots, and any wallet that was added or left out
```

### Tests and results

| What | Command | Result |
| --- | --- | --- |
| Rules, tree, proofs, cheating with cards, passes | `npm test` | 32 of 32 |
| The lane against OpenFour's real contracts, on a local fork of BSC testnet | `npm run test:openfour` | 6 of 6 |
| The lane inside OpenFour's mainnet Core and Registry, on a local copy of BNB Smart Chain | `npm run test:mainnet` | 2 of 2. All 288 wallets on the list took a pass, 10 new wallets bought with one, 40 other tries were refused |
| Getting past the lane in OpenFour's live mainnet Core, as read-only calls: no proof, random bytes, a copied proof, a bent proof, another launch, a made-up crowd, a used pass, too much | `npm run attack` | All 120 tries of a bot were refused, and all 20 regulars got in |
| Published records against the chain | `npm run audit` | 25 of 25 random buys match |
| Steady hands, rebuilt from the stored events | `npm run audit -- <root>` | The same 288 wallets and the same root |

`npm test` and the build run on GitHub Actions for every push, and the audit runs once a day.

## Threat model

| Someone tries to | What happens |
| --- | --- |
| Make a card without being on the list | There is no valid proof to make. A forged or edited one fails the check |
| Put another name on a card | The name and a random number are inside the signed text. Change either and the proof fails |
| Use a signature for another list | The signed text names the list, so it works for that one only |
| Pass off a list they made up | The check page says "Not one of our lists". It recomputes the root from the wallets and the rule |
| Publish a doctored list, us included | A rebuild from chain data gives another root and names the wallets |
| Copy a proof from the mempool and buy first | The proof is made for one buyer's address. For another it fails |
| Use a pass twice, or on two wallets | One pass gives one number for each launch, whoever uses it, and the lane remembers it |
| Copy a waiting request for a pass | The copier has used up their own pass. The secret behind the copied one is still yours, and it works |
| Fill the lane with new wallets | A new wallet is not on the list. The list was fixed before the launch |
| Name a launch like a known one | The check page shows the launch's full address and says to compare it |

What this does not protect you from:

- **People who already know your wallet.** The lists are public. Whoever has your address can see which lists it is on.
- **Small crowds.** The size of the crowd is the biggest thing on every card. The smallest lists have 10 wallets.
- **Two cards under one name.** They narrow the crowd to the wallets on both lists. The page works that number out before
  you sign and refuses below 10. It only knows about cards made in the same browser.
- **Timing and money trails.** A pass has to rest for an hour, so a pass taken at 12:00 cannot be matched with a buy at
  12:01. Funding the new wallet from the listed one undoes all of it, and so does using both in one wallet app whose node
  logs its users.
- **This site's host.** It sees your internet address, which of 256 record files you open and which list you load. The
  short link stores the card with us. The long link carries the whole proof and stores nothing.
- **Phishing.** A page that gets you to sign the same text learns your wallet and can make that one card. For a pass the
  signature is the secret itself. Both texts say so.
- **Lent or sold passes.** A pass is a secret, and secrets can be shared. One buy per launch, up to a limit, keeps the
  damage small.

**Why a pass has a public step and a card does not.** A normal wallet signature contains a random number, so one wallet
can sign the same text in many ways ([there is a test for it](test/passes.test.ts)). Nothing in it can serve as a "used"
mark that is both unique and private. A card therefore cannot promise "one per wallet", and says so. The lane needs that
promise, so the wallet registers a secret once, in public, and only the link between the two steps is private.

## Limits

- A card shows which side of a line a wallet was on. It shows no amounts, and a small trade that doubled is a double.
- It proves control of a wallet, not a person. Somebody with two wallets can make two cards. We drop wallets that bought
  exactly the same launches, and a careful person gets past that.
- One wallet can make cards under several names. Do not use cards where one wallet must mean one seat.
- "Held" means at least 95% of the tokens were still in the wallet at the reading. Moving them to another wallet counts as
  letting go. A buy counts from 0.1% of the usual supply, on launches made by somebody else.
- Profit counts sales in the wallet's own name on the curve. Sales through a bot's contract name the bot and are not
  counted, so some winners are missing. Trades after graduation are not read.
- Contract wallets cannot sign for a card.
- The contracts have not been audited, and the lane has not been used on mainnet.
- The setup points and keys behind both proof systems come from the public ceremonies of Aztec and Semaphore. If all
  their participants worked together, proofs could be forged.

## Misuse

- **Selling a token with a card.** "I doubled on this" can be used to pump. A card is about one past month, says nothing
  about what the holder owns now, and the site says that it is not advice.
- **Vouching for somebody else.** The name on a card is whatever the maker typed. Read it as "a wallet on this list
  vouched for this name".
- **Finding targets.** The lists make it easier to see who did well. Block explorers already show that. We publish no
  balances and no amounts in money.

## What is real and what is staged

- **Real:** every trade, balance, list and number on the site, read from BNB Smart Chain mainnet. The circuit, the proofs
  and the contracts.
- **Staged, and labelled where you see it:** the practice wallet and its record, a made-up trader whose key is public so
  that anyone can try the site. Its lists are copies of real ones with that wallet added, and its cards say "Practice
  card". The practice launch, its 25 passes and its one buy were made by us on a local copy of BNB Smart Chain, and they
  exist only inside the calls that `/launch` makes. The six sample cards on `/groups` are practice cards with real proofs,
  and one of them is forged on purpose. The names on the landing page, such as @kai, are examples.
- **Not done:** no trader outside the project has made a card yet.

## Prior work, and what is new here

- [Semaphore](https://semaphore.pse.dev) for anonymous group membership, and
  [heyanon and spartan-ecdsa](https://personaelabs.org) by Personae Labs for proving that a wallet signature belongs to a
  set. We use the first and follow the idea of the second.
- [Callscan](https://zkverify.io/blog/revolutionizing-privacy-preserving-trading-verification-in-crypto) makes
  zero-knowledge PnL cards for closed trades, from a connected Solana wallet.
- In this hackathon, [Holdfast](https://github.com/nguyenhuuthang1206-byte/holdfast) is the closest: holders of a token
  register first, their balances are followed for a while, and then a fresh wallet can claim a perk or an early buy on
  OpenFour with a proof. [Topeng](https://github.com/irham3/topeng) does something like it for creators, who launch from
  a fresh wallet and prove how many of their earlier launches sold out.
  [Juice](https://github.com/123456ganz/juice) checks a proof inside the buy call.
- [Proof of Reputation](https://github.com/kox3ik/proof-of-reputation-openfour), from the BNB Bangkok hackathon, prices
  OpenFour trades by a score for each wallet. The score and the wallet are both public.

What we add: as far as we found in public repositories on 27 December 2026, this is the only entry in this hackathon
whose eligible wallets come from their past Four.meme trading, rebuilt from mainnet data. Nobody signs up or registers
beforehand, so a wallet qualifies for what it did before the tool existed. The rule is part of the root, and anyone can
rebuild the list and compare. Two measurements are ours too: how many wallets a trader's post points at
([`src/core/posts.ts`](src/core/posts.ts)), and that steady hands and not winners should open a lane
([`scripts/study.ts`](scripts/study.ts)).

## Next

1. The final lists for December, after the month ends. Cards made with the lists of today stay valid.
2. A page where a listed wallet takes its pass, and one lane on a real OpenFour launch with a creator who wants it.
3. An outside review of `Passes` and the lane, and then an application for the preset on OpenFour's mainnet Registry.
4. Private lookups, so that the host does not even see which record file you open.

## Run it

```
npm ci
npm run dev                                          # the site, on localhost

npm --prefix contracts ci && npm run contracts       # once, before the tests
npm test
```

`npm run collect`, `npm run holding` and `npm run lists` rebuild everything under `public/lists` from chain data. The site
is static, plus two small functions in `api/` that store sealed cards for short links. On Vercel those use a Blob store.
Without one the site falls back to long links. There is no other server and no secret in the code.

## License

MIT, see [LICENSE](LICENSE). `circuit/vendor/keccak256` is Noir's keccak256 library under Apache-2.0
([notice](circuit/vendor/keccak256/NOTICE.md)), and `contracts/src/openfour` holds the interfaces from OpenFour's
developer kit. Built with Noir, Barretenberg, Semaphore, OpenZeppelin Contracts, viem, React and Vite. Typefaces: Anybody
and Sofia Sans, both under the SIL Open Font License.
