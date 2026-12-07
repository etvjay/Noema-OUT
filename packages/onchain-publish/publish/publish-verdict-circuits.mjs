// Publish the five Phase 13 verdict circuits: mint 94 own Transistors, tapeout
// NVDAX, OUSG, NVDAON, USDY, XAUT in order on the Noema processor, verify live.
// LIVE. Spends 0.01 BEM + 5 x 0.0013 OKB value + gas from the publishing wallet.
// Wallet key read from wallet.key (chmod 600, gitignored). Never printed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, http, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const RPC = 'https://rpc.xlayer.tech';
const BEM = '0x60e62efa9405d6873c5deabd4e6cc91c25363952';
const PROCESSOR = '0x7d846A3eBEc0139047247aD7ed32e24E4885b74a';
const TRANSISTORS = '0xBE8fa0Be40d50f8Bfb805A127B379999AD5b0eC7';
const TAPEOUT_FEE = 1300000000000000n; // 0.0013 OKB per circuit, as in B1
const MINT_FEE_BEM = 1000000n; // protocolFee(), flat per mint call
const MINT_AMOUNT = 94n;

const key = readFileSync(new URL('./wallet.key', import.meta.url), 'utf8').trim();
const account = privateKeyToAccount(key);
const pub = createPublicClient({ transport: http(RPC) });
const wallet = createWalletClient({ account, transport: http(RPC) });
const log = (step, o) => console.log(JSON.stringify({ step, ...o }));
const receipt = { chainId: 196, wallet: account.address, processor: PROCESSOR, transistors: TRANSISTORS, steps: [], circuits: {} };

const erc20 = parseAbi([
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address) returns (uint256)',
  'function allowance(address owner, address spender) returns (uint256)'
]);
const transAbi = parseAbi([
  'function mint(uint256 id, uint256 amount)',
  'function balanceOf(address account, uint256 id) returns (uint256)',
  'function protocolFee() returns (uint256)'
]);
const cpuAbi = parseAbi([
  'function tapeout(bytes netlist, uint32 nIn, uint32 nOut) returns (uint256)',
  'function nextId() returns (uint256)',
  'function circuitInfo(uint256 circuitId) returns (uint256 nIn, uint256 nOut, uint256 nState, uint256 gateCount)',
  'function eval(uint256 circuitId, bytes inputs) returns (bytes outputs)'
]);

const circuits = JSON.parse(
  readFileSync(new URL('../../phase13-circuits/outputs/circuits.json', import.meta.url), 'utf8')
).circuits;

function packAllOnes(nIn) {
  const byteCount = Math.ceil(nIn / 8);
  const bytes = new Uint8Array(byteCount).fill(0xff);
  const excess = byteCount * 8 - nIn;
  if (excess > 0) bytes[byteCount - 1] = 0xff >> excess;
  return `0x${Buffer.from(bytes).toString('hex')}`;
}

async function send(label, to, abi, fn, args, value = 0n) {
  const hash = await wallet.writeContract({ address: to, abi, functionName: fn, args, value });
  const r = await pub.waitForTransactionReceipt({ hash });
  log(label, { hash, block: Number(r.blockNumber), status: r.status });
  receipt.steps.push({ label, hash, block: Number(r.blockNumber), status: r.status });
  if (r.status !== 'success') throw new Error(label + ' failed');
  return r;
}

// 1. Pre-checks (live)
const block = await pub.getBlockNumber();
const bem = await pub.readContract({ address: BEM, abi: erc20, functionName: 'balanceOf', args: [account.address] });
const okb = await pub.getBalance({ address: account.address });
const tBal = await pub.readContract({ address: TRANSISTORS, abi: transAbi, functionName: 'balanceOf', args: [account.address, 0n] });
const allowance = await pub.readContract({ address: BEM, abi: erc20, functionName: 'allowance', args: [account.address, TRANSISTORS] });
const fee = await pub.readContract({ address: TRANSISTORS, abi: transAbi, functionName: 'protocolFee' });
const nextIdBefore = await pub.readContract({ address: PROCESSOR, abi: cpuAbi, functionName: 'nextId' });
log('precheck', { block: Number(block), bem: bem.toString(), okb: okb.toString(), transistorsId0: tBal.toString(), allowance: allowance.toString(), protocolFee: fee.toString(), nextId: Number(nextIdBefore) });
receipt.precheck = { block: Number(block), bemBase: bem.toString(), okbBase: okb.toString(), transistorsId0: tBal.toString(), allowanceBase: allowance.toString(), protocolFeeBase: fee.toString(), nextId: Number(nextIdBefore) };
if (bem < MINT_FEE_BEM) throw new Error('BEM below mint fee 0.01');
if (okb < 7000000000000000n) throw new Error('OKB below 0.007 safety floor');
if (fee !== MINT_FEE_BEM) throw new Error(`protocolFee changed: ${fee}`);

// 2. approve BEM -> Transistors, only if allowance is short
if (allowance < MINT_FEE_BEM) {
  await send('approve-transistors', BEM, erc20, 'approve', [TRANSISTORS, MINT_FEE_BEM]);
} else {
  log('approve-transistors', { skipped: true, allowance: allowance.toString() });
}

// 3. Simulate mint(0,94), then mint
const sim = await pub.simulateContract({ address: TRANSISTORS, abi: transAbi, functionName: 'mint', args: [0n, MINT_AMOUNT], account });
log('simulate-mint', { ok: true });
await send('mint-94', TRANSISTORS, transAbi, 'mint', [0n, MINT_AMOUNT]);
const balAfterMint = await pub.readContract({ address: TRANSISTORS, abi: transAbi, functionName: 'balanceOf', args: [account.address, 0n] });
log('mint-balance', { id0: balAfterMint.toString() });
receipt.mintBalanceId0 = balAfterMint.toString();
if (balAfterMint < MINT_AMOUNT) throw new Error('mint did not deliver 94 Transistors');

// 4. Tapeout each circuit in order
for (const c of circuits) {
  const nextBefore = await pub.readContract({ address: PROCESSOR, abi: cpuAbi, functionName: 'nextId' });
  const simT = await pub.simulateContract({
    address: PROCESSOR, abi: cpuAbi, functionName: 'tapeout',
    args: [c.netlistHex, c.nIn, 1], value: TAPEOUT_FEE, account
  });
  const expectedId = simT.result;
  log(`simulate-tapeout-${c.key}`, { circuitId: Number(expectedId), nextIdBefore: Number(nextBefore) });
  const r = await send(`tapeout-${c.key}`, PROCESSOR, cpuAbi, 'tapeout', [c.netlistHex, c.nIn, 1], TAPEOUT_FEE);
  const circuitId = Number(expectedId);
  // 5. Verify live
  const info = await pub.readContract({ address: PROCESSOR, abi: cpuAbi, functionName: 'circuitInfo', args: [BigInt(circuitId)] });
  const evalSealed = await pub.readContract({ address: PROCESSOR, abi: cpuAbi, functionName: 'eval', args: [BigInt(circuitId), c.inputs.packed] });
  const evalOnes = await pub.readContract({ address: PROCESSOR, abi: cpuAbi, functionName: 'eval', args: [BigInt(circuitId), packAllOnes(c.nIn)] });
  const sealedOut = `0x${Buffer.from(evalSealed.slice(2), 'hex').toString('hex')}`;
  const onesOut = `0x${Buffer.from(evalOnes.slice(2), 'hex').toString('hex')}`;
  const sealedVerdict = evalSealed.length >= 2 ? Number(`0x${Buffer.from(evalSealed.slice(2), 'hex')[0]?.toString(16) ?? '0'}`) : null;
  const onesVerdict = evalOnes.length >= 2 ? Number(`0x${Buffer.from(evalOnes.slice(2), 'hex')[0]?.toString(16) ?? '0'}`) : null;
  log(`verify-${c.key}`, {
    circuitId, nIn: Number(info[0]), nOut: Number(info[1]), nState: Number(info[2]), gateCount: Number(info[3]),
    evalSealed: sealedOut, evalSealedVerdict: sealedVerdict, expectedVerdict: c.localVerdict,
    evalAllOnes: onesOut, evalAllOnesVerdict: onesVerdict
  });
  if (Number(info[0]) !== c.nIn || Number(info[1]) !== 1 || Number(info[3]) !== c.gateCount) {
    throw new Error(`${c.key}: circuitInfo mismatch`);
  }
  if (sealedVerdict !== c.localVerdict) throw new Error(`${c.key}: sealed eval ${sealedVerdict} != expected ${c.localVerdict}`);
  if (onesVerdict !== 1) throw new Error(`${c.key}: all-ones eval ${onesVerdict} != 1`);
  receipt.circuits[c.key] = {
    objectId: c.objectId, circuitId, tapeoutHash: r.transactionHash, tapeoutBlock: Number(r.blockNumber),
    nIn: c.nIn, gateCount: c.gateCount, transistorsBurned: c.gateCount,
    evalSealed: sealedOut, evalSealedVerdict: sealedVerdict, expectedVerdict: c.localVerdict,
    evalAllOnes: onesOut, evalAllOnesVerdict: onesVerdict
  };
}

// Final balances
const bemEnd = await pub.readContract({ address: BEM, abi: erc20, functionName: 'balanceOf', args: [account.address] });
const okbEnd = await pub.getBalance({ address: account.address });
const tEnd = await pub.readContract({ address: TRANSISTORS, abi: transAbi, functionName: 'balanceOf', args: [account.address, 0n] });
const nextEnd = await pub.readContract({ address: PROCESSOR, abi: cpuAbi, functionName: 'nextId' });
receipt.final = { bemBase: bemEnd.toString(), okbBase: okbEnd.toString(), transistorsId0: tEnd.toString(), nextId: Number(nextEnd) };
receipt.spend = {
  bemBase: (BigInt(receipt.precheck.bemBase) - bemEnd).toString(),
  okbBase: (BigInt(receipt.precheck.okbBase) - okbEnd).toString()
};
log('final', receipt.final);
log('spend', receipt.spend);
writeFileSync(new URL('./publish-verdict-circuits-receipt.json', import.meta.url), JSON.stringify(receipt, null, 2));
console.log('DONE', JSON.stringify(receipt, null, 2));
