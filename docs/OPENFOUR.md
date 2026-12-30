# The lane, for OpenFour's reviewers

OpenFour's developer guide says that modules and presets are registered by OpenFour, after a review of the code, the
tests and a description. This page is that description. The contracts have had no outside audit yet.

It answers the question that OpenFour [put to builders](https://x.com/OpenFour_dev/status/2134277912346186153) on 19
December: how to prove that you are on the allowlist without showing your address.

**In one sentence:** the preset is Bonding V1, but during the first seconds of a launch only somebody who proves
"I hold one of the passes of this list" can buy, once and up to a limit, and nobody learns which pass it was.

## What would be registered

Three calls on the Registry. Core, FeeRouter and every existing module stay as they are.

| Call | Key | Implementation |
| --- | --- | --- |
| `upsertModule`, kind 3 (trade) | `module.trade.receipts_lane` | [`LaneTradeModule`](../contracts/src/LaneTradeModule.sol) |
| `upsertModule`, kind 5 (custom data) | `module.data.receipts_lane` | [`LaneDataModule`](../contracts/src/LaneDataModule.sol) |
| `upsertPreset` | A new id | Bonding V1 (`1778027615722`) with the two modules above and [`LanePresetValidator`](../contracts/src/LanePresetValidator.sol) |

Token, vault, curve and migration are the ones of Bonding V1, so graduation and the PancakeSwap pool work as they do
today. The code that does this on a fork is `register()` in [`scripts/lane.ts`](../scripts/lane.ts).

[`Passes`](../contracts/src/Passes.sol) is not a module and needs no registration. It is one contract without an owner or
settings, and every launch can use the same one. Each list has a tree of 16 levels, and every pass is a leaf at the
bottom. Until 29 December the tree grew only as deep as it needed to, and since a Semaphore proof may climb fewer levels
than the most it allows, a listed wallet could have hidden a tree of its own secrets under one pass, each able to buy.
A review by an AI agent that had not written the code found this. [A test](../test/passes.test.ts) tries the attack
and checks that it fails.

## What a creator sets

`tradeParams` is one tuple. `moduleEncodeSchema()` describes it, so a launch form that reads schemas can show the fields.
All other module parameters are empty, except those of Bonding V1.

| Field | Type | Allowed |
| --- | --- | --- |
| `passes` | `address` | The `Passes` contract that the validator was deployed with |
| `list` | `uint256` | Not zero. The Merkle root of the wallets that can take a pass |
| `laneSeconds` | `uint256` | Not zero, and at most `longestLane` of the validator. We suggest 3,600 for mainnet. On our testnet copy it is 150 days, for the practice launch |
| `maxPerPass` | `uint256` | Not zero, and at most `saleAmount / minCrowd`, so that the smallest allowed crowd fits in the sale |
| `minCrowd` | `uint256` | 10 or more |

The planner on our `/launch` page shows what the last three mean for a launch, and asks Core on mainnet about four buys
with them, as read-only calls.

There are no fees. The modules return no fee tier and `feeShareBps` is 0.

## What a buy looks like

During the lane `buy` and `buyByBudget` need 320 bytes in their `proof` argument: `(uint256 root, uint256 nullifier,
uint256[8] points)`, a Semaphore v4 proof with the token as its scope and the buyer as its message. After the lane the
argument is ignored. Selling is never restricted.

`evaluate` returns a refusal, it does not revert. The reasons in `revertData`:

| Error | When |
| --- | --- |
| `LaneNeedsPass(uint256 opensAt)` | The lane is open and there is no proof |
| `PassAlreadyUsed()` | This pass has bought in this launch |
| `UnknownRoot()` | The proof is about a crowd that never existed |
| `CrowdTooSmall(uint256 crowd, uint256 needed)` | Fewer passes were taken than the creator asked for |
| `StillResting(uint256 usableAt)` | The proof uses a crowd that is younger than an hour |
| `BadProof()` | The proof is wrong, or was made for another buyer or launch |

A buy above the limit fails in Core with `CoreErrTradeMax`. The Core on mainnet passes the other reasons on, so a trade
page finds them in the failed call. The Core on BSC testnet answers `CoreErrTradeRejected` instead. There a page has to
call `evaluate` to show the reason, as `refusal()` in [`src/core/openfour.ts`](../src/core/openfour.ts) does.

**To index:** `PassUsed(uint256 indexed nullifier, uint256 amount)` from the custom data module, with `passBuys()` and
`passTokens()` as totals, and `PassTaken(uint256 indexed list, address indexed wallet, uint256 commitment, uint256 crowd,
uint256 root)` from `Passes`. `opensAt()` on the trade module says when the launch opens to everyone.

**What the trade page would need:** a step that makes the proof in the buyer's browser. It is `usePass()` in
[`src/core/pass.ts`](../src/core/pass.ts), it loads 5.2 MB of Semaphore files once, and our `/launch` page runs it.

## The checklist from the developer guide

| Asked for | Where |
| --- | --- |
| `init` runs once, token and Core are not zero | `initializer` and the first `require` in both modules. The implementations are locked |
| The context's token is the bound token | `evaluate` and `afterHook` |
| Only Core writes state | `onlyFourCore` on both hooks of the data module. The trade module is `view` |
| A refusal is returned, with a custom error | `_refused`. A failing proof check is caught, and its reason passed on |
| The data module records what happened and approves nothing | `afterHook` runs after the trade and only marks the pass |
| Schema in the order of the parameters, stable `descriptor`, version and raw parameters saved | Both modules |
| Rules across modules are in the validator | One `Passes` contract for all launches, the longest lane, and the limit for one pass against the size of the sale. The first two are fixed when the validator is deployed |
| No owner, no upgrade, no outside signer | None of the four contracts has one. The implementations sit behind OpenFour's beacons, so only the owner of the Registry can replace them |

## Where it has run

| Where | Command | Result |
| --- | --- | --- |
| Our own OpenFour set on a local fork of BSC testnet, made with OpenFour's `fork-deploy` | `npm run test:openfour` | 6 of 6 |
| Our own OpenFour set on BSC testnet itself, made the same way | `npm run rounds`, and `/testnet` on our site | Three launches with a lane of ten minutes: 90 buys with a pass went through and 105 other tries were refused, all of them ours. Anyone can take a pass, buy and create a launch there. The addresses are in [`src/web/testnet.json`](../src/web/testnet.json) |
| OpenFour's live mainnet Core and Registry, on a local copy of BNB Smart Chain | `npm run test:mainnet` | 2 of 2. All 199 wallets on the list of 26 December took a pass. Ten new wallets bought with one, 40 other tries were refused, and after the lane anyone could buy |
| OpenFour's live mainnet Core, with read-only calls that carry the modules along | `npm run attack` | All 120 tries of a bot were refused, and all 20 buyers with a pass were let in |

In the third one the copy lets us act as the owner of the Registry for the three calls above, and as the wallets on
the list. The fourth one is described in [the README](../README.md#the-door-on-launch), and `/launch` on our site does the
same with four buttons. Nothing was sent to mainnet.

## What to look at twice

- **The list is the creator's choice.** The modules check that a buyer is on it, not that it is fair. A creator can use a
  list of their own wallets and buy the sale with their passes before anyone else, for up to an hour. The root is public
  in the launch, so a trade page should name the lists it knows and warn about others.
  [`/launch#start`](https://receipts-lime-xi.vercel.app/launch#start) on our site does this for every launch with a lane
  on testnet. It needs nothing but view calls: `shownAt()` in [`src/web/testnet.ts`](../src/web/testnet.ts). If you want
  it enforced on the chain, the validator is the place: it can hold the roots you accept.
- **Passes can be lent or sold.** One buy for each pass, up to a limit, is the only brake.
- **Somebody with many listed wallets gets many passes.** For our December lists they would have had to hold with all of
  them before the lists existed. The lists leave out new wallets and count look-alike wallets once: on 29 December that
  took a fleet of 70 steady hands down to one. A new month can still be farmed, with three small buys a wallet that mostly
  come back on selling, and whoever holds many passes also learns that the other buys came from the rest.
- **Gas.** In mainnet's Core a buy with a pass used about 801,800 gas, against about 517,000 for the same buy after the
  lane. Taking a pass costs about 710,000 gas, once for each list.
- **Trust in the setup.** The proof system is Semaphore v4 with its own circuit, keys and verifier, unchanged. It runs
  on BN254, which the Ethereum Foundation
  [said on 6 December 2026](https://blog.ethereum.org/2026/12/06/bn254-security-warning) should now be treated as
  insecure. Whoever could break it could forge passes and buy as often as they like during the lane, each time up to
  the limit. Nobody would learn which pass bought, and a launch is open to all once its lane ends.
