import fhevmPlugin from '@fhevm/hardhat-plugin-v3';
import hardhatToolboxViemPlugin from '@nomicfoundation/hardhat-toolbox-viem';
import { defineConfig } from 'hardhat/config';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * Deployer key for BSC testnet.
 * Resolution order:
 *   1. BSC_TESTNET_PRIVATE_KEY environment variable
 *   2. secrets/wallets.testnet.json (supplier wallet), which is git-ignored
 * Never commit keys. These are testnet-only wallets with no value.
 */
function bscTestnetKey(): string[] {
  const envKey = process.env.BSC_TESTNET_PRIVATE_KEY;
  if (envKey && /^0x[0-9a-fA-F]{64}$/.test(envKey)) return [envKey];
  const secretsFile = join(here, '..', 'secrets', 'wallets.testnet.json');
  if (existsSync(secretsFile)) {
    const data = JSON.parse(readFileSync(secretsFile, 'utf8'));
    const supplier = data.wallets?.find((w: { id: string }) => w.id === 'supplier');
    if (supplier?.privateKey) return [supplier.privateKey];
  }
  return [];
}

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, fhevmPlugin],
  solidity: {
    profiles: {
      default: {
        version: '0.8.27',
      },
      production: {
        version: '0.8.27',
        settings: {
          optimizer: { enabled: true, runs: 200 },
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: 'edr-simulated',
      chainType: 'l1',
    },
    localhost: {
      type: 'http',
      chainType: 'l1',
      chainId: 31337,
      url: 'http://127.0.0.1:8545',
    },
    bscTestnet: {
      type: 'http',
      chainType: 'l1',
      chainId: 97,
      url: process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com',
      accounts: bscTestnetKey(),
    },
  },
});
