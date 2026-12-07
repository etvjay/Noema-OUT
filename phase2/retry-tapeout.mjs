// Retry tapeout only. Processor + 2 Transistors already exist from publish-b1 run.
// Correct signature per TAP-02 §6: tapeout(bytes netlist, uint32 nIn, uint32 nOut).
import { readFileSync, writeFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, http, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
const RPC='https://rpc.xlayer.tech';
const P='0x7d846A3eBEc0139047247aD7ed32e24E4885b74a';
const key=readFileSync(new URL('./publish/wallet.key', import.meta.url),'utf8').trim();
const account=privateKeyToAccount(key);
const pub=createPublicClient({transport:http(RPC)});
const wallet=createWalletClient({account,transport:http(RPC)});
const abi=parseAbi(['function tapeout(bytes netlist, uint32 nIn, uint32 nOut) returns (uint256)','function nextId() returns (uint256)']);
const sim=await pub.simulateContract({address:P,abi,functionName:'tapeout',args:['0x0000000200000300000004000004',2,1],account:account.address,value:1300000000000000n});
console.log('simulate OK, circuitId', sim.result.toString());
const hash=await wallet.writeContract({address:P,abi,functionName:'tapeout',args:['0x0000000200000300000004000004',2,1],value:1300000000000000n});
const r=await pub.waitForTransactionReceipt({hash});
console.log(JSON.stringify({hash,block:Number(r.blockNumber),status:r.status}));
const next=await pub.readContract({address:P,abi,functionName:'nextId'});
console.log('nextId after', next.toString());
writeFileSync(new URL('./publish/publish-b1-receipt.json', import.meta.url), JSON.stringify({chainId:196,wallet:account.address,processor:P,transistors:'0xBE8fa0Be40d50f8Bfb805A127B379999AD5b0eC7',circuitId:Number(sim.result),tapeoutHash:hash,tapeoutBlock:Number(r.blockNumber),status:r.status,nextIdAfter:Number(next)},null,2));
