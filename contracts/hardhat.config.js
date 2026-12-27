// OpenFour's developer kit compiles with viaIR, and so do the three contracts that plug into it. Everything else is
// compiled without: that pipeline needs many minutes for Semaphore's table of verification keys.
const settings = { optimizer: { enabled: true, runs: 200 } };
const plain = { version: '0.8.24', settings };
const kit = { version: '0.8.24', settings: { ...settings, viaIR: true } };

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    compilers: [plain],
    overrides: { 'src/LaneTradeModule.sol': kit, 'src/LaneDataModule.sol': kit, 'src/LanePresetValidator.sol': kit },
  },
  networks: {
    hardhat: {
      chainId: process.env.FORK ? Number(process.env.CHAIN ?? 97) : 31337,
      initialBaseFeePerGas: 0,
      forking: process.env.FORK ? { url: process.env.FORK } : undefined,
      chains: { 56: { hardforkHistory: { cancun: 0 } }, 97: { hardforkHistory: { cancun: 0 } } },
      throwOnTransactionFailures: false, // answer like a real node: with a hash, also when the transaction fails
    },
  },
  paths: { sources: './src', cache: './cache', artifacts: './artifacts' },
};
