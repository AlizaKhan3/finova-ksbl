import '../src/env.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Connection, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import bs58 from 'bs58';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const secretsDir = path.join(__dirname, '../secrets');
const file = path.join(secretsDir, 'devnet-keypair.json');
const rpc = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

fs.mkdirSync(secretsDir, { recursive: true });
const keypair = process.argv.includes('--airdrop-only') && fs.existsSync(file)
  ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, 'utf8'))))
  : Keypair.generate();

fs.writeFileSync(file, JSON.stringify(Array.from(keypair.secretKey)));
const secret = bs58.encode(keypair.secretKey);
console.log('Devnet public key:', keypair.publicKey.toBase58());
console.log('Keypair file (gitignored):', file);
console.log('');
console.log('Add this line to server/.env and restart the API:');
console.log(`SOLANA_SECRET_KEY=${secret}`);
console.log(`SOLANA_RPC_URL=${rpc}`);
console.log('');

const connection = new Connection(rpc, 'confirmed');
try {
  const signature = await connection.requestAirdrop(keypair.publicKey, LAMPORTS_PER_SOL);
  const latest = await connection.getLatestBlockhash();
  await connection.confirmTransaction({ signature, ...latest }, 'confirmed');
  const balance = await connection.getBalance(keypair.publicKey);
  console.log(`Airdrop confirmed. Balance: ${balance / LAMPORTS_PER_SOL} SOL`);
  console.log(`https://explorer.solana.com/tx/${signature}?cluster=devnet`);
} catch (error) {
  console.warn(`Airdrop did not complete: ${error.message}`);
  console.warn('Request devnet SOL at https://faucet.solana.com using the public key above.');
  console.warn('The API still runs without funds: events stay in local mock mode until the wallet can pay a fee.');
}
