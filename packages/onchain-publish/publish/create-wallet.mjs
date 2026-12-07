#!/usr/bin/env node
/**
 * Step 1: create a FRESH dedicated publishing wallet (X Layer only).
 * Writes the private key to exactly one file (wallet.key, chmod 600, gitignored).
 * Prints/writes ONLY the public address. The key is never printed, never logged.
 */
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { writeFileSync, chmodSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const keyPath = join(dir, "wallet.key");
const addrPath = join(dir, "wallet-address.json");

if (existsSync(keyPath)) {
  // Never rotate silently: the address is already published elsewhere.
  console.error("wallet.key already exists; refusing to overwrite. Delete it manually to regenerate.");
  process.exit(1);
}

const privateKey = generatePrivateKey();
const account = privateKeyToAccount(privateKey);

writeFileSync(keyPath, privateKey + "\n", { mode: 0o600 });
chmodSync(keyPath, 0o600);
writeFileSync(
  addrPath,
  JSON.stringify(
    {
      address: account.address,
      chain: "X Layer (chain id 196)",
      purpose: "dedicated tapeout() publishing wallet for the Phase 2 AND circuit",
      createdAt: new Date().toISOString(),
      keyFile: "wallet.key (chmod 600, gitignored, never printed)"
    },
    null,
    2
  ) + "\n"
);

// gitignore the key file wherever this directory is committed
writeFileSync(
  join(dir, ".gitignore"),
  "wallet.key\n",
  { flag: "a" }
);

console.log(JSON.stringify({ address: account.address }));
