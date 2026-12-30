# Receipts

[![test](https://github.com/KingClaszzz/receipts/actions/workflows/test.yml/badge.svg)](https://github.com/KingClaszzz/receipts/actions/workflows/test.yml)

**Show the card, not the wallet.**

- Live: [receipts-lime-xi.vercel.app](https://receipts-lime-xi.vercel.app)
- On BSC testnet, with your own wallet or without one: [receipts-lime-xi.vercel.app/testnet](https://receipts-lime-xi.vercel.app/testnet)
- The design in full: [receipts-lime-xi.vercel.app/paper](https://receipts-lime-xi.vercel.app/paper)

Receipts turns a wallet's month on Four.meme into cards that anyone can check, without showing which wallet it was. The
same record can open the first minutes of an OpenFour launch to wallets that hold what they buy, and the launch never
learns who they are.

On 19 December OpenFour [asked](https://x.com/OpenFour_dev/status/2134277912346186153): "Can you prove you're on the
allowlist without revealing your address?" The lane is our answer, and it runs on BSC testnet. In the first minutes only
wallets on a list can buy, once each, and nobody can see which of them did, not even the launch's maker.

Nobody signs up. The lists come from every Four.meme trade of December 2026 on BNB Smart Chain, so 3,304 wallets are
on them before anyone opens the site, with bots left out, and a card for one of the six main lists hides its maker among
199 to 1,156 of them.

![The landing page: a field for a wallet address, and a rack of graded cards for December 2026](docs/cards.png)

An entry for the Four.meme track of the BNB Chain Privacy Hackathon. It is not affiliated with Four.meme or OpenFour.

## Try it

No wallet and no funds are needed for any of this. Steps 1 to 3 take two minutes and show the whole idea. The rest
shows what else the same lists can do.

1. **Check a post.** On [`/post`](https://receipts-lime-xi.vercel.app/post), press *Try a real December trade*. Most of them fit one wallet. Then write
   your own words and watch the crowd change.
2. **Check a card.** On [`/check`](https://receipts-lime-xi.vercel.app/check), press *Check the example* and then *Check a forged copy*. The copy has another name
   written on it, and the proof notices.
3. **Make a card.** On [`/cards`](https://receipts-lime-xi.vercel.app/cards), press *Use the practice wallet*, pick a card and press *Seal the practice card*. The
   proof is made in your own tab, in 5 to 15 seconds on a laptop. The first one takes longest. Further down, the page counts how many wallets a
   post about the same trades would point at, and how far several cards together narrow the crowd.
4. **Let people into a group.** On [`/groups`](https://receipts-lime-xi.vercel.app/groups), press *Try it with six sample cards*. Two can come in. The page says why
   the other four cannot.
5. **Attack the lane.** On [`/launch`](https://receipts-lime-xi.vercel.app/launch), send a bot, a regular, a copied proof and a used pass to the door of a practice
   launch. The answers come from the Core that OpenFour runs on BNB Smart Chain mainnet, through
   [read-only calls that carry our contracts along](#the-door-on-launch).
6. **See who had a head start.** Below the door, on [`/launch#start`](https://receipts-lime-xi.vercel.app/launch#start), compare a launch without a lane, one
   with a lane, and one whose maker brought a list of their own. Any Four.meme launch of 1 to 26 December that somebody
   bought can be looked up there by its address.
7. **Plan a lane.** Further down on [`/launch`](https://receipts-lime-xi.vercel.app/launch), set the length, the limit and the smallest crowd, see what December says
   about them, and press *Try these rules in OpenFour's Core*.

The same works for real on BSC testnet. You need no wallet and no test BNB: press *Use a guest account*.

8. **Buy in a shut launch.** On [`/testnet`](https://receipts-lime-xi.vercel.app/testnet), show nothing and be refused, then show a practice pass and buy. Sell again.
9. **Take a pass of your own**, wait an hour, switch to the other account and buy with it.
10. **Create a launch.** At the end of the planner on [`/launch`](https://receipts-lime-xi.vercel.app/launch), give your rules a name and send them.

The whitepaper is a page of the site too, on [`/paper`](https://receipts-lime-xi.vercel.app/paper): the design, the attacks, the measurements and the limits in one
piece. It prints.

### Where to look

| Judged on | Weight | Where |
| --- | --- | --- |
| Privacy and threat model | 30% | [What stays private](#what-stays-private-who-can-still-see-it-and-how-others-check-the-rules), [Threat model](#threat-model), with a leak in our own site, bots in our own lists and a flaw in our own contract, [Limits](#limits), [Misuse](#misuse) |
| Ecosystem fit | 25% | [The lane on OpenFour](#the-lane-on-openfour), [On BSC testnet](#on-bsc-testnet), [a page for OpenFour's reviewers](docs/OPENFOUR.md), [The four themes](#the-four-themes-of-the-track) |
| Innovation | 20% | [Prior work, and what is new here](#prior-work-and-what-is-new-here) |
| Execution, tests and security reasoning | 15% | [Tests and results](#tests-and-results), [Rebuild a list yourself](#rebuild-a-list-yourself), [What is real and what is staged](#what-is-real-and-what-is-staged) |
| User experience | 10% | [Try it](#try-it). Nothing there needs a wallet |

## The four themes of the track

| The track asks for | What Receipts does | Page |
| --- | --- | --- |
| Tools that leak less about a trader | Reads a post before it is sent, counts the wallets it could be, and offers words or a card that point at a crowd | [`/post`](https://receipts-lime-xi.vercel.app/post) |
| Groups that check who may join without linking a wallet to a person | A link that asks for one card, and a page that checks all answers at once | [`/groups`](https://receipts-lime-xi.vercel.app/groups) |
| Fair launches with rules that anyone can audit | A lane for regulars. Its rules are stored in the launch, its list can be rebuilt from the chain, and a page shows who had a head start in any launch of the month | [`/launch`](https://receipts-lime-xi.vercel.app/launch) |
| Showing one part of a record and not the rest | Six separate cards, and a count of how far several of them narrow the crowd | [`/cards`](https://receipts-lime-xi.vercel.app/cards) |

BNB Chain's [privacy whitepaper](https://www.bnbchain.org/en/blog/introducing-bnb-chains-privacy-whitepaper-public-settlement-private-books)
of 14 December asks for the same split everywhere: settlement stays public, what matters can be checked, and nothing more
is shown than is needed. A card and a pass both work that way.

## The problem, and who has it

**Traders** are judged on their record, and there are two ways to show it. A screenshot of a profit can be made in a
minute, so nobody believes it. A wallet address cannot be faked, but it shows every buy you ever made, what you still
hold, and what you buy next.

What you buy next is worth money to others. A 2026 paper calls copy trading the dominant strategy for buying into
memecoins ([Luo et al.](https://arxiv.org/abs/2601.08641)). The node provider QuickNode has a guide to
[a bot that repeats one wallet's buys on Four.meme](https://www.quicknode.com/guides/quicknode-products/streams/copytrading-bot)
within seconds. In a study by Avail, which sells a tool against it, a trader who is copied on Hyperliquid pays a median of
63 basis points more per trade ([The Block](https://www.theblock.co/news/defi/2026-10-28-avail-launches-shieldtx-privacy-tool-targeting-copy-trading-bots-on-hyperliquid-431977)).

Leaving the address out does not help. Trades are public, so "2.31x on CAT" can be looked up, and people do it for big
wins: in October 2025 Lookonchain traced a BNB Chain memecoin trade that turned about $3,000 into $2 million to its
wallet, and [Cointelegraph](https://cointelegraph.com/news/crypto-trader-turns-3k-2m-650x-return-cz-memecoin) printed
the start of the address. Of the 20,997 trades of
December that ended with a profit, 11,083 (52.8%) are the only one of their launch with that result to two decimals. Of
the 1,915 that at least doubled, it is 1,772 (92.5%).

| In a post | Could be | On a card | Could be |
| --- | --- | --- | --- |
| "Held 5 of 7 for an hour" | 39 wallets | Steady hands | 199 wallets |
| "Held CAT for a day" | 8 wallets | Diamond hands | 982 wallets |
| "Held CAT until it graduated" | 50 wallets | Graduate | 1,032 wallets |
| "Buyer #41 of CAT" | 1 wallet | Early bird | 1,126 wallets |
| "Up on CAT, FROG and DOG" | 1 wallet | Hat trick | 1,156 wallets |
| "2.31x on CAT" | 1 wallet | Doubler | 545 wallets |

The words are examples. The number is for the wallet in the middle of each list, naming the launch that most others share.
Bots are not counted on either side.

[`/post`](https://receipts-lime-xi.vercel.app/post) does this for your own words before you send them. It picks out the launch, the result, the time held and
the place in the queue, counts the wallets with such a trade, and shows what would point at more of them. Any word it
cannot read, it names, and then the number is the most the crowd can be. For some, such as being a launch's dev, a
holder's rank or a win rate, it says what they give away. It loads the whole month at once and counts in your tab, so the
site never learns what you wrote. It has the trades up to the cut of the lists, 26 December for now, so a trade from after
that is not in it.

**Groups** that only want real holders ask members to connect a wallet to a bot, and the bot learns which account owns
what.

**Launch creators** want the first minutes to go to people who stay. Today they can hold an open race, which bots win, or
publish a list of addresses.

**Buyers** cannot tell who had a head start. In December 582 launches had 20 wallets or more come after their first
block. In 281 of them (48.3%) somebody besides the creator had bought in the very block the coin was made in, and in the
middle one of those they took 9.3% of a billion tokens. Nobody can see a coin before that block, so they knew it was
coming, or they watched transactions that were still waiting. The chain does not say which. Cova, who leads business
development at Four.meme, [wrote on 15 December](https://x.com/covachong/status/2132736596193718505) that buyers spend hours
working out who controls a coin's supply, and asked for disclosures that anyone can verify and that keep the finances of the
people in them private.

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
| Took profit on three launches or more | 86.6% (395 wallets) | 93.4% |
| Everyone | 70.4% (10,673 wallets) | 84.7% |
| Steady hands: held most of their launches for an hour | 29.6% (34 wallets) | 36.2% |

Past winners are the first to sell to you. Past holders are the ones who stay. So a card can show a win, but only
patience opens the lane. The steady group is small, 34 wallets with 226 later buys, so read it as a direction and not as a
rate. Until 29 December this row counted 94 wallets and said 19.3%, before we left out bots (see
[Threat model](#threat-model)). `npm run lists` prints every number in this section.

## What stays private, who can still see it, and how others check the rules

| | People you show it to | This site | Anyone reading the chain |
| --- | --- | --- | --- |
| Which wallet is yours | No | No. Everyone loads the same file | No |
| What the card says | Yes | Yes, if you use the short link | No, a card is not a transaction |
| A post you try on `/post` | No, until you send it | No. It sees that you loaded the month's trades | No |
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
- **The site:** its Content-Security-Policy lets it talk to itself and to two public BSC nodes, one for mainnet and one for testnet. Your browser enforces
  that.

## How it works

![Public trades become lists. A card is proved in the browser and checked by anyone. A pass is taken in public and used from a new wallet to buy in an OpenFour launch](docs/how-it-works.png)

**Lists.** A collector reads the public events of Four.meme's TokenManager2 and of OpenFour Core on BNB Smart Chain, and
then the balance behind every buy ten minutes, an hour and a day later. Balances matter: many people sell through a
trading bot's contract, and the sale event then names the bot. Nobody signs up. A wallet is on a list because of what it
did before this tool existed.

| Card | True for wallets that | Wallets |
| --- | --- | --- |
| Steady hands | bought three launches or more and still held most of them an hour later | 199 |
| Diamond hands | held a launch for a full day | 982 |
| Graduate | still held a launch when it graduated | 1,032 |
| Early bird | were among the first 100 to buy a launch that graduated | 1,126 |
| Hat trick | took profit on three launches or more | 1,156 |
| Doubler | at least doubled their money on a launch | 545 |

30 graduated launches also have cards of their own, for example for the 81 wallets that still held 4GACHA when it
graduated. No list is made for fewer than 10 wallets. Three kinds of wallet are left out, because they would make the
crowd look bigger than it is. Contracts, because they cannot sign. 3,288 new wallets, which had sent fewer than 10
transactions before their first buy of the month: bots that make a launch look popular use hundreds of them. And 1,786
wallets that bought the same launches as one that started earlier, or much the same: five or more in common, and at least
half of all that either bought. That is one person or one bot, so of each such group only the first counts.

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

## On BSC testnet

`/testnet` sends real transactions, from your own wallet or a guest account. OpenFour has not registered our modules on its own testnet, so we
made a copy of its contracts there with its [developer kit](https://openfour.dev), which points at the same deployed code.
[`src/web/testnet.json`](src/web/testnet.json) has every address and the transactions that set it up, among them one buy
with a pass and three that the lane refused.

| Contract | On BSC testnet, with its source |
| --- | --- |
| `Passes` | [0x92fe606e99168ca3227097e8504ccb5601fabfda](https://repo.sourcify.dev/97/0x92fe606e99168ca3227097e8504ccb5601fabfda) |
| `LaneTradeModule` | [0x1b043dbd17dd3649ca3c77de8fae5f2fe6242e49](https://repo.sourcify.dev/97/0x1b043dbd17dd3649ca3c77de8fae5f2fe6242e49) |
| `LaneDataModule` | [0xe7c002b32e839780dfa78b4931386fd5623190ba](https://repo.sourcify.dev/97/0xe7c002b32e839780dfa78b4931386fd5623190ba) |
| `LanePresetValidator` | [0x98d28ad01e44d49545906463c86ef09ea90c033b](https://repo.sourcify.dev/97/0x98d28ad01e44d49545906463c86ef09ea90c033b) |

Sourcify compiled the sources of all four, and the two libraries they use, and got exactly the code that is on the chain.

These contracts are from 29 December, after the flaw described under [Threat model](#threat-model). Passes taken on
testnet before then were on the old `Passes` and have to be taken again.

- **The list** is the December list of steady hands plus 250 practice seats, whose keys are public. A wallet on the
  December list takes its pass itself. Anybody else can use a seat: your signature becomes the secret of the pass, so only
  you can use it, although the seat is public. 25 seats hold practice passes that anyone can use at once.
- **Guest accounts** are for visitors without a wallet or test BNB. The page makes two accounts, keeps their keys in your
  browser, and fills each with 0.001 test BNB when you use it. The money comes from a purse whose key is public, so there
  is no server behind it, and anyone could empty it. If it is empty, the page says so.
- **The signer.** OpenFour's site signs every launch before Core accepts it. On our copy the signer's key is public, so
  that anyone can create a launch.
- **Who sees what.** The page asks a public testnet node about your address, so that node can see both of your accounts if
  you use them in one browser. The chain shows only that a new wallet held one of the passes, unless it was
  a practice pass, whose secret is public. All guest accounts are
  filled from one purse, so a guest can be recognised as a guest.

`node scripts/deploy.ts` sets all of this up, and the top of [the script](scripts/deploy.ts) says what it needs.

## The lane on OpenFour

The lane is OpenFour's standard bonding launch with one module swapped and one added. OpenFour's Core is not changed.

| Contract | Slot | What it does |
| --- | --- | --- |
| [`LaneTradeModule`](contracts/src/LaneTradeModule.sol) | Trade | While the lane is open, `evaluate` reads a 320-byte proof from the last argument of `buy`. A good pass may buy up to a limit. Anything else is refused with a reason. Selling is never restricted |
| [`LaneDataModule`](contracts/src/LaneDataModule.sol) | Custom data | Marks the pass as used in the same transaction |
| [`LanePresetValidator`](contracts/src/LanePresetValidator.sol) | Validator | Refuses another `Passes` contract, a lane longer than the most it was deployed with, and a limit at which fewer passes than the smallest crowd could buy the whole sale |
| [`Passes`](contracts/src/Passes.sol) | None | Stands alone. Any other contract can use it too |

A creator sets five values: the `Passes` contract, the list, the length of the lane, the most tokens one pass can buy,
and the smallest crowd a buyer must be hidden among (never below 10). The modules describe these through
`IOpenFourModuleSchema`, so a launch form that reads schemas can show them without extra code. The creator's own first buy
needs a pass as well.

The lane is closed to strangers and not merely cheaper for regulars, because OpenFour caps what a module can add to the
fee at 10%, and a module cannot waive the anti-sniper surcharge.

In OpenFour's mainnet Core, on a local copy, a buy with a pass used about 801,800 gas and one after the lane about 517,000.
At 0.05 gwei that is 0.00004 BNB against 0.00003. Taking a pass, once for a month, costs about 710,000 gas, also
0.00004 BNB.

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

### What a launch shows

`/launch` also looks launches up. For one with a lane it reads from the chain when strangers can buy, which list opens
it, how many passes have bought and for what share of the sale. The maker cannot change any of these rules. If the list is
one we publish, the page says so and links to it. If not, it says that the list may hold nothing but the maker's own
wallets. To show that warning we made a launch on testnet with a dozen wallets of our own, named "Receipts own list".

For a Four.meme launch of December it shows who else bought in the very block the coin was made in, and what they and the
maker took. This comes from [`starts.json`](public/lists/starts.json), one file that every visitor loads. The address you
look up stays after the # in a link, so it does not reach our server. Only a launch that is not in the file is asked
about at the public testnet node.

Without a lane anyone can look up every buyer, and nobody can tell who was let in first. With a lane it is the other way round.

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
there today. Every wallet with steady hands takes a pass, new wallets buy, and bots try to. On the real chain only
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
| Rules, tree, reading a post, proofs, cheating with cards, passes | `npm test` | 47 of 47 |
| The lane against OpenFour's real contracts, on a local fork of BSC testnet | `npm run test:openfour` | 6 of 6 |
| The lane inside OpenFour's mainnet Core and Registry, on a local copy of BNB Smart Chain | `npm run test:mainnet` | 2 of 2. All 199 wallets on the list of 26 December took a pass, 10 new wallets bought with one, 40 other tries were refused |
| Getting past the lane in OpenFour's live mainnet Core, as read-only calls: no proof, random bytes, a copied proof, a bent proof, another launch, a made-up crowd, a used pass, too much | `npm run attack` | All 120 tries of a bot were refused, and all 20 regulars got in |
| The lane on BSC testnet, in three launches with real transactions | `npm run rounds` | 90 buys with a private pass from 90 new wallets went through. 105 other tries were refused: no pass, a copied proof, one for another launch, too much, a used pass. The traders and the bot are ours |
| Published records against the chain | `npm run audit` | 25 of 25 random buys match |
| Steady hands, rebuilt from the stored events | `npm run audit -- <root>` | The same 199 wallets and the same root |

`npm test` and the build run on GitHub Actions for every push, and the audit is scheduled there once a day.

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
| Hide more passes behind the one a wallet takes | Every pass sits 16 levels deep in its tree, as deep as a proof can reach, so there is no room under a pass. Until 29 December there was, see below |
| Copy a waiting request for a pass | The copier has used up their own pass. The secret behind the copied one is still yours, and it works |
| Fill the lane with new wallets | A new wallet is not on the list. The list was fixed before the launch |
| Farm the list of next month | This works, and it is cheap. A wallet gets on a list by what it did, so ten small transfers and then three small buys held for an hour earn a pass for the next month. A buy has to be 0.1% of the supply, which costs from about 0.007 BNB early in a launch, and most of it comes back on selling. Our rules leave out the bots that are already there, not somebody who sets out to farm. One pass buys once, up to a limit, so a farmer takes many small shares |
| Hold most of the passes, to learn who the rest are | Whoever holds many passes knows that the other buys came from the rest. The crowd of an honest buyer is the passes that are not theirs. Copies count once, so a fleet of look-alike wallets gets one pass |
| Push somebody off a list by copying their buys | Copies count once, and the wallet that bought first stays. Somebody who starts earlier and then buys everything you bought can still take your place for that month |
| Open a lane for friends, with passes of their own | The preset accepts one `Passes` contract and a longest lane, both fixed when it is deployed: an hour is what we suggest for mainnet, and our testnet copy has 150 days for the practice launch. A creator can still name a list of their own wallets. The list is stored in the launch, so `/launch` names the lists we publish and warns about any other, and `/testnet` buys only in launches with ours |
| Change a lane after the launch | Its creator cannot. The rules are written once, when the launch is made, and no function changes them. OpenFour could: its Registry owns the beacons behind every module, so whoever owns the Registry can replace the code for all launches that use it. That holds for every launch on OpenFour. On our testnet copy that owner is us |
| Take a pass with a wallet that never signs the same way twice | The page asks for the signature twice before it takes the pass, and stops if they differ |
| Name a launch like a known one | The check page shows the launch's full address and says to compare it |

What this does not protect you from:

- **People who already know your wallet.** The lists are public. Whoever has your address can see which lists it is on.
- **Small crowds.** The size of the crowd is the biggest thing on every card. The smallest lists have 10 wallets.
- **Bots we do not catch.** The lists leave out new wallets and wallets that buy much like an earlier one. Somebody with
  several old wallets that buy different launches still counts several times, and then the crowd is smaller than the
  number on the card.
- **Two cards under one name.** They narrow the crowd to the wallets on both lists. The page works that number out before
  you sign and refuses below 10. It only knows about cards made in the same browser.
- **Timing and money trails.** A pass has to rest for an hour, so a pass taken at 12:00 cannot be matched with a buy at
  12:01. Funding the new wallet from the listed one undoes all of it, and so does using both in one wallet app whose node
  logs its users.
- **This site's host.** It sees your internet address and which pages you open. It cannot tell which wallet you look up
  or which card you make, because everybody loads the same file and the rest happens in the tab. That ends when you share
  the card or open its check page: the short link and the picture store the card with us, and the check page loads the
  list of that card. The long link carries the whole proof and stores nothing.
- **Phishing.** A page that gets you to sign the same text learns your wallet and can make that one card. For a pass the
  signature is the secret itself. Both texts say so.
- **Lent or sold passes.** A pass is a secret, and secrets can be shared. One buy per launch, up to a limit, keeps the
  damage small.

**A leak we found in our own site.** Until 28 December the records were in 256 files, by the first two characters of the
address, and a card loaded the list it needed. Each request looked harmless. Together, the files that one visit opened
fitted a single wallet for 1,932 of the 4,563 wallets on our lists (42%), and for 180 of the 288 with steady hands. Now
there is one file for everybody, a little over 1 MB compressed. The browser finds the wallet in it and builds the list of
a card from it. `node scripts/leak.ts` prints these numbers. A proof can only be made if that list has the published root,
and [a test](test/claims.test.ts) checks every list we publish.

**Bots in our own lists.** On 29 December we checked who was really on the lists. Of the 231 wallets that still held one
of the two launches called CCB when it graduated, 228 had sent fewer than 10 transactions before they bought it, and 200
had sent none: most likely one bot that makes a launch look popular. 70 of the 288 wallets with steady hands had bought
more than 40 launches each, mostly the same ones, from wallets with 359 to 32,454 earlier transactions. The lists now
leave out new wallets and count look-alike wallets once, as described under [How it works](#how-it-works). That took the
wallets on our lists from 4,563 to 3,304 and steady hands from 288 to 199, and it left that CCB under the floor of 10,
so it has no list now. One wallet of the fleet of 70 is still a steady hand, as the first of its group. The numbers come
from `eth_getTransactionCount` on an archive node, so anyone can check them. Lists that were published before stay where
they are, because cards were made with them. The check page says that such a card was made with a list we replaced, and
a group's door does not let it in.

**A flaw in our own contract.** On 29 December an AI agent that had not written the code reviewed the contracts and the site. It found one serious flaw.
A wallet on a list may take one pass, but the tree that held the passes was only as deep as it needed to be, and a
Semaphore proof may climb fewer levels than the 16 it allows. So a wallet could take a pass whose secret was really the
top of a small tree of its own secrets, and each of those could buy once in every launch: hundreds of buys behind one
wallet on the list, none of them counted in the crowd. It could only have been used on testnet, where 55 of the 61 passes were ours. Now the tree
always has 16 levels and every pass is at the bottom, so there is no room under a pass, and
[a test](test/passes.test.ts) shows the attack failing. We moved the lane on testnet to new contracts.

The review found smaller things too, all fixed: a stored card could be replaced by another one under its short number,
names at a group's door could differ only by hidden characters or by letters that look the same, and the lane's data
module now refuses a used pass on its own as well, not only through the trade module.

**Why a pass has a public step and a card does not.** A normal wallet signature contains a random number, so one wallet
can sign the same text in many ways ([there is a test for it](test/passes.test.ts)). Nothing in it can serve as a "used"
mark that is both unique and private. A card therefore cannot promise "one per wallet", and says so. The lane needs that
promise, so the wallet registers a secret once, in public, and only the link between the two steps is private.

## Limits

- `/post` reads launches, results, times held and places in the queue, in English and Chinese. It does not count amounts
  of money, dates, addresses or words it does not know. It names each of them, and says that the real crowd is smaller.
  It reads fixed patterns, so it can miss a detail that is put in another way, and it cannot see pictures. It has the
  trades up to the cut of the lists, so a trade from after that is not in it.
- A card shows which side of a line a wallet was on. It shows no amounts, and a small trade that doubled is a double.
- It proves control of a wallet, not a person. Somebody with two wallets can make two cards. We leave out new wallets and
  wallets that buy much like an earlier one, and somebody with old wallets that buy different launches gets past that.
- One wallet can make cards under several names. Do not use cards where one wallet must mean one seat.
- "Held" means at least 95% of the tokens were still in the wallet at the reading. Moving them to another wallet counts as
  letting go. A buy counts from 0.1% of the usual supply, on launches made by somebody else.
- Profit counts sales in the wallet's own name on the curve. Sales through a bot's contract name the bot and are not
  counted, so some winners are missing. Trades after graduation are not read.
- Contract wallets cannot sign for a card.
- A lane needs its crowd first. At least 10 of the 199 wallets have to take a pass an hour before a launch, and nobody has
  done that on mainnet. One pass serves every launch that uses the list, so the crowd grows with each of them, but the
  list of a new month starts from zero.
- The contracts have not been audited, and the lane has not been used on mainnet. The review of 29 December was done
  by an AI agent, not by auditors.
- `Passes` leaves the scope of a proof to the contract that checks it. The lane uses the launch's address, so another
  contract that uses the same `Passes` has to pick scopes that cannot be the address of a launch.
- Anybody can store text shaped like a card under a short link, because the server does not check proofs. A check
  page always checks the proof, so a stored fake fails there, but somebody could fill the store. The long link stores
  nothing and keeps working.
- Both proof systems use the curve BN254, with setup points from the public ceremonies of Aztec and Semaphore. Proofs
  could be forged if all participants of a ceremony worked together, or if the curve is broken. On 6 December 2026 the
  Ethereum Foundation [wrote](https://blog.ethereum.org/2026/12/06/bn254-security-warning) that BN254 should now be
  treated as insecure. No attack has been published. A forger could make a card for a list they are not on, or buy in
  the lane without a pass. They still could not tell which wallet made a card or which pass bought: the
  [Mopro team](https://zkmopro.org/blog/bn254-post-quantum-migration/) notes that the private inputs stay hidden. Today
  a card holds no money and the lane runs on testnet. On mainnet a forger could buy as often as they like during the
  lane's hour, so the lane would protect nobody, like a launch without one.

## Misuse

- **Selling a token with a card.** "I doubled on this" can be used to pump. A card is about one past month, says nothing
  about what the holder owns now, and the site says that it is not advice.
- **One good trade passed off as a good trader.** A card shows one side of a record. 257 of the 545 wallets on the
  Doubler list, and 531 of the 1,156 with a hat trick, lost money on more than half of the trades they sold from.
- **Vouching for somebody else.** The name on a card is whatever the maker typed. Read it as "a wallet on this list
  vouched for this name".
- **Finding targets.** The lists make it easier to see who did well. Block explorers already show that. We publish no
  balances and no amounts in money.
- **Looking up somebody else's post.** `/post` says how many wallets a post fits and never which. Whoever wants to know
  can already work it out from the public trades, which is why the writer should hear it first.

## What is real and what is staged

- **Real:** every trade, balance, list and number on the site, read from BNB Smart Chain mainnet. The circuit, the proofs
  and the contracts.
- **Staged, and labelled where you see it:** the practice wallet and its record, a made-up trader whose key is public so
  that anyone can try the site. Its lists are copies of real ones with that wallet added, and its cards say "Practice
  card". The practice launch behind the door on `/launch`, its 25 passes and its one buy were made by us on a local copy of
  BNB Smart Chain, and they exist only inside the calls that the page makes. The six sample cards on `/groups` are practice cards with real proofs,
  and one of them is forged on purpose. The names on the landing page, such as @kai, are examples.
- **On testnet:** the transactions on `/testnet` are real, and test BNB has no value. The copy of OpenFour, the practice
  seats, the purse for guests and the launches named "Receipts practice launch" and "Receipts own list" are ours. So is every trader and the bot
  in the [three test launches](docs/rounds.json).
- **Not done:** no trader outside the project has made a card yet.

## Prior work, and what is new here

- [Semaphore](https://semaphore.pse.dev) for anonymous group membership, and
  [heyanon and spartan-ecdsa](https://personaelabs.org) by Personae Labs for proving that a wallet signature belongs to a
  set. We use the first and follow the idea of the second.
- [Callscan](https://zkverify.io/blog/revolutionizing-privacy-preserving-trading-verification-in-crypto) makes
  zero-knowledge PnL cards for closed trades, from a connected Solana wallet.
- [Proof of Reputation](https://github.com/kox3ik/proof-of-reputation-openfour), from the BNB Bangkok hackathon, prices
  OpenFour trades by a score for each wallet. The score and the wallet are both public.
- [PrivacyNote](https://x.com/OpenFour_dev/status/2136414592096260584) by ZKore has been live on OpenFour since 25 December.
  A buyer gets notes of a fixed value and redeems them to a fresh wallet with a zero-knowledge proof, so it hides where a
  purchase ends up. It does not decide who may buy first. The lane does, and hides who did.

The lane is not a new mechanism. Other entries in this hackathon also let a new wallet prove membership inside an OpenFour
buy. What differs is who gets in, and who decides that:

| Entry | Who can prove something | Who decides |
| --- | --- | --- |
| [Private Fair Minute](https://github.com/DiamondzShadow/doggy-private-fair-minute) | One verified person, one capped share | The admin of the group, who checks accounts |
| [Clean Lane](https://github.com/mumuAP/clean-lane-fourmeme) | Early buyers who are not known bundlers | A curator who screens them |
| [Holdfast](https://github.com/nguyenhuuthang1206-byte/holdfast) | Holders of one token who registered, then kept it | The rules of the contract, from the day they register |
| [Topeng](https://github.com/irham3/topeng) | Creators whose earlier launches with it sold out | The registry it runs, from the first launch with it |
| [Juice](https://github.com/123456ganz/juice) | Wallets on the list of a launch, with fee tiers | Whoever sets the root of the launch |
| **Receipts** | Wallets that held what they bought on Four.meme last month | A public rule over public trades. Anyone can rebuild the list |

So nobody signs up, no admin admits anyone, and a wallet qualifies for what it did before the tool existed. We compared
the descriptions of the 52 projects listed for this track on HackQuest on 27 December 2026, and of the 57 listed on 29
December, and found no other that starts from past Four.meme trades. Most of them seal the bids of a launch, which is a
different problem. The closest idea is [Encore](https://github.com/sontrh/encore), on GitHub since 28 December: a maker
whose coin lived enters a book on chain, and can later vouch for a new coin from a new wallet. It starts from past coins
and is for makers. Receipts starts from past trades, is for traders, and nobody enters anything. Entries in other tracks
check an address or a payment for leaks. We found none that reads what a trader is about to say.

Also ours: the cards themselves, which need no transaction and work outside a launch, the reader behind `/post`, and two
measurements. One counts how many wallets a trader's post points at ([`src/core/posts.ts`](src/core/posts.ts)). The other shows that steady hands and
not winners should open a lane ([`scripts/study.ts`](scripts/study.ts)).

## Next

1. The final lists for December, after the month ends. Cards made with the lists of today stay valid.
2. Passes on mainnet, and one lane on a real OpenFour launch with a creator who wants it. Lists for single coins are
   published already, so a maker could open the next launch to whoever held their last one until it graduated.
3. An outside review of `Passes` and the lane, and then an application for the preset on OpenFour's mainnet Registry.
4. Passes for groups. The same contract can give one seat for each wallet in a chat, with the group in place of the launch.
5. Cards on the wallets' own curve, secp256k1, with no setup and nothing from BN254. The public key of a listed wallet can
   be read from the buys it sent, so nobody has to register one.
6. Trades collected every day, so that `/post` knows the trades of today. Now it has those up to the cut of the lists.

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
