// Preloaded into OpenFour's fork script when the chain is a local fork. Blocks there are instant, and the quarter of
// a second for which ethers remembers an account's nonce is then too long.
const { join } = require('node:path');
const api = require(require.resolve('ethers', { paths: [join(process.cwd(), '..'), process.cwd()] }));
const Slow = api.JsonRpcProvider;
class Instant extends Slow {
  constructor(url, network, options) {
    super(url, network, { ...options, cacheTimeout: -1 });
    this.pollingInterval = 50;
  }
}
for (const o of [api, api.ethers]) Object.defineProperty(o, 'JsonRpcProvider', { value: Instant, configurable: true });
