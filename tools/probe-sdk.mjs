import * as sdk from '@zama-fhe/sdk';
import * as chains from '@zama-fhe/sdk/chains';
import * as nodeR from '@zama-fhe/sdk/node';

console.log('exports:', Object.keys(sdk).filter((k) => !/^[A-Z]/.test(k)).slice(0, 80).join(', '));
const Z = sdk.ZamaSDK;
console.log('ZamaSDK methods:', Z ? Object.getOwnPropertyNames(Z.prototype).join(', ') : 'none');
console.log('bscTestnet:', JSON.stringify(chains.bscTestnet, null, 1));
console.log('node exports:', Object.keys(nodeR).join(', '));
