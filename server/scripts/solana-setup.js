import '../src/env.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, Transaction, TransactionInstruction, sendAndConfirmTransaction } from '@solana/web3.js';
import bs58 from 'bs58';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(__dirname, '../.env');
const rpc = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

function readEnv() {
  return fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
}

function upsert(text, key, value) {
  const line = `${key}=${value}`;
  if (new RegExp(`^${key}=`, 'm').test(text)) {
    return text.replace(new RegExp(`^${key}=.*$`, 'm'), line);
  }
  return `${text.replace(/\s*$/, '')}\n${line}\n`;
}

let secret = (process.env.SOLANA_SECRET_KEY || '').trim();
if (secret) {
  console.log('SOLANA_SECRET_KEY is already set. server/.env was not changed.');
} else {
  const keypair = Keypair.generate();
  secret = bs58.encode(keypair.secretKey);
  const next = upsert(upsert(readEnv(), 'SOLANA_SECRET_KEY', secret), 'SOLANA_RPC_URL', rpc);
  fs.writeFileSync(envFile, next);
  console.log('Wrote a new devnet keypair into server/.env. That file is gitignored.');
}

const keypair = Keypair.fromSecretKey(bs58.decode(secret));
const address = keypair.publicKey.toBase58();
console.log(`Public key: ${address}`);
console.log(`Explorer:   https://explorer.solana.com/address/${address}?cluster=devnet`);
console.log('');

const connection = new Connection(rpc, 'confirmed');
let airdropped = false;
for (let attempt = 1; attempt <= 3; attempt += 1) {
  try {
    const signature = await connection.requestAirdrop(keypair.publicKey, LAMPORTS_PER_SOL);
    const latest = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature, ...latest }, 'confirmed');
    const balance = await connection.getBalance(keypair.publicKey);
    console.log(`Airdrop confirmed on attempt ${attempt}. Balance: ${balance / LAMPORTS_PER_SOL} SOL`);
    console.log(`https://explorer.solana.com/tx/${signature}?cluster=devnet`);
    airdropped = true;
    break;
  } catch (error) {
    console.warn(`Airdrop attempt ${attempt} failed: ${error.message}`);
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
  }
}

const balance = await connection.getBalance(keypair.publicKey);
if (balance >= 5000) {
  const memo = 'FINOVA|v1|env_check|throwaway|' + '0'.repeat(64);
  const instruction = new TransactionInstruction({
    programId: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
    keys: [{ pubkey: keypair.publicKey, isSigner: true, isWritable: false }],
    data: Buffer.from(memo, 'utf8'),
  });
  try {
    const signature = await sendAndConfirmTransaction(connection, new Transaction().add(instruction), [keypair], { commitment: 'confirmed' });
    console.log('Sample memo anchored. This signature is safe to share. The memo has no personal data.');
    console.log(`https://explorer.solana.com/tx/${signature}?cluster=devnet`);
  } catch (error) {
    console.warn(`Memo anchor did not confirm: ${error.message}`);
  }
}

if (!airdropped) {
  console.warn('');
  console.warn('The faucet did not complete. Request devnet SOL yourself:');
  console.warn(`https://faucet.solana.com`);
  console.warn(`Paste this public key: ${address}`);
  console.warn('Restart the API after the wallet has a balance. Until then events stay local and still verify.');
}
