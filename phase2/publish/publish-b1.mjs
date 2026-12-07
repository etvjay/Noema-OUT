// B1 publish: create Noema processor -> mint 2 own Transistors -> tapeout AND.
// LIVE. Spends 0.11 BEM + 0.0013 OKB from the publishing wallet.
// Wallet key read from wallet.key (chmod 600, gitignored). Never printed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, http, parseAbi, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const RPC = 'https://rpc.xlayer.tech';
const FACTORY = '0x1f09DAeFA827f02CBb40967cc91b259763760761';
const BEM = '0x60e62efa9405d6873c5deabd4e6cc91c25363952';
const TAPEOUT_FEE = 1300000000000000n;
const NETLIST = '0x0000000200000300000004000004';

const key = readFileSync(new URL('./wallet.key', import.meta.url), 'utf8').trim();
const account = privateKeyToAccount(key);
const pub = createPublicClient({ transport: http(RPC) });
const wallet = createWalletClient({ account, transport: http(RPC) });
const log = (step, o) => console.log(JSON.stringify({ step, ...o }));
const receipt = { chainId: 196, wallet: account.address, steps: [] };

const erc20 = parseAbi(['function approve(address spender, uint256 amount) returns (bool)', 'function balanceOf(address) returns (uint256)', 'function allowance(address owner, address spender) returns (uint256)']);
const factoryAbi = parseAbi(['function createCPU(string name, string symbol, string description, uint256 supplyCap, uint256 mintPrice) returns (address)', 'function cpuCount() returns (uint256)', 'function cpuAt(uint256) returns (address)', 'function deployFee() returns (uint256)']);
const transAbi = parseAbi(['function mint(uint256 id, uint256 amount)', 'function balanceOf(address account, uint256 id) returns (uint256)', 'function circuits() returns (address)']);
const cpuAbi = parseAbi(['function tapeout(bytes netlist, uint256 nIn, uint256 nOut) returns (uint256)', 'function nextId() returns (uint256)', 'function transistors() returns (address)']);

async function send(label, to, abi, fn, args, value = 0n) {
  const hash = await wallet.writeContract({ address: to, abi, functionName: fn, args, value });
  const r = await pub.waitForTransactionReceipt({ hash });
  log(label, { hash, block: Number(r.blockNumber), status: r.status });
  receipt.steps.push({ label, hash, block: Number(r.blockNumber), status: r.status });
  if (r.status !== 'success') throw new Error(label + ' failed');
  return r;
}

// Pre-checks
const bem = await pub.readContract({ address: BEM, abi: erc20, functionName: 'balanceOf', args: [account.address] });
const okb = await pub.getBalance({ address: account.address });
log('precheck', { bem: bem.toString(), okb: okb.toString() });
if (bem < 11000000n) throw new Error('BEM below 0.11');
if (okb < 1400000000000000n) throw new Error('OKB below fee+gas');

// 1. approve factory 0.1 BEM
await send('approve-factory', BEM, erc20, 'approve', [FACTORY, 10000000n]);
// 2. createCPU
const countBefore = await pub.readContract({ address: FACTORY, abi: factoryAbi, functionName: 'cpuCount' });
const r2 = await send('createCPU', FACTORY, factoryAbi, 'createCPU', ['Noema', 'NOEMA', 'Noema Economic Objects evaluated by deterministic TapeOut circuits', 100000n, 0n]);
const processor = await pub.readContract({ address: FACTORY, abi: factoryAbi, functionName: 'cpuAt', args: [countBefore] });
log('processor', { processor, index: Number(countBefore) });
receipt.processor = processor;
const transistors = await pub.readContract({ address: processor, abi: cpuAbi, functionName: 'transistors' });
log('transistors', { transistors });
receipt.transistors = transistors;
// 3. approve transistors 0.01 BEM
await send('approve-transistors', BEM, erc20, 'approve', [transistors, 1000000n]);
// 4. mint(0,2)
await send('mint', transistors, transAbi, 'mint', [0n, 2n]);
const bal = await pub.readContract({ address: transistors, abi: transAbi, functionName: 'balanceOf', args: [account.address, 0n] });
log('mint-balance', { id0: bal.toString() });
receipt.mintBalanceId0 = bal.toString();
// 5. tapeout AND
const nextId = await pub.readContract({ address: processor, abi: cpuAbi, functionName: 'nextId' });
log('nextId-before', { nextId: Number(nextId) });
const r5 = await send('tapeout', processor, cpuAbi, 'tapeout', [NETLIST, 2n, 1n], TAPEOUT_FEE);
receipt.circuitIdExpected = Number(nextId);
receipt.tapeoutHash = r5.transactionHash;
receipt.tapeoutBlock = Number(r5.blockNumber);
// 6. verify live: nextId advanced + eval
const nextAfter = await pub.readContract({ address: processor, abi: cpuAbi, functionName: 'nextId' });
log('verify', { nextIdAfter: Number(nextAfter), circuitId: Number(nextId) });
receipt.nextIdAfter = Number(nextAfter);
writeFileSync(new URL('./publish-b1-receipt.json', import.meta.url), JSON.stringify(receipt, null, 2));
console.log('DONE', JSON.stringify(receipt, null, 2));
