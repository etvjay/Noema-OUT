import { createPublicClient, http, parseAbi } from 'viem';
const pub = createPublicClient({ transport: http('https://rpc.xlayer.tech') });
const P='0x7d846A3eBEc0139047247aD7ed32e24E4885b74a';
const W='0xD8E03769d8620af7a11f485C48FC076Fc15cbf46';
const abi=parseAbi(['function tapeout(bytes netlist, uint256 nIn, uint256 nOut) returns (uint256)','function TAPEOUT_FEE() returns (uint256)','function nextId() returns (uint256)','function transistors() returns (address)','function implementation() returns (address)']);
try { console.log('TAPEOUT_FEE', (await pub.readContract({address:P,abi,functionName:'TAPEOUT_FEE'})).toString()); } catch(e){ console.log('TAPEOUT_FEE err', e.shortMessage||e.message); }
try { console.log('impl', await pub.readContract({address:P,abi,functionName:'implementation'})); } catch(e){ console.log('impl err', e.shortMessage||e.message); }
// simulate tapeout
try {
  const r = await pub.simulateContract({ address:P, abi, functionName:'tapeout', args:['0x0000000200000300000004000004',2n,1n], account:W, value:1300000000000000n });
  console.log('simulate OK', r.result);
} catch(e){ console.log('simulate REVERT', e.shortMessage||e.message, '\ncause:', e.cause?.shortMessage||'', '\ndata:', e.data||e.cause?.data||''); }
