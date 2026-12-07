import { createPublicClient, http, parseAbi } from 'viem';
const pub = createPublicClient({ transport: http('https://rpc.xlayer.tech') });
const P='0x7d846A3eBEc0139047247aD7ed32e24E4885b74a';
const abi=parseAbi(['function eval(uint256 circuitId, bytes inputs) returns (bytes outputs)','function circuitInfo(uint256 id) returns (uint256, uint256, uint256, uint256)','function nextId() returns (uint256)']);
const info = await pub.readContract({address:P,abi,functionName:'circuitInfo',args:[1n]});
console.log('circuitInfo(1)', info.map(String));
for (const b of ['0x00','0x01','0x02','0x03']) {
  const out = await pub.readContract({address:P,abi,functionName:'eval',args:[1n,b]});
  console.log(`eval(1, ${b}) = ${out}`);
}
