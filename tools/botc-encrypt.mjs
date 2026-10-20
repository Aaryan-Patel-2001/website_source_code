#!/usr/bin/env node
// Produces assets/botc/secret.json: a GitHub fine-grained token encrypted with a passcode.
//
//   node tools/botc-encrypt.mjs [--owner X] [--repo Y] [--path games.json] [--branch main]
//                               [--expires YYYY-MM-DD] [--iterations N] [--out assets/botc/secret.json]
//   node tools/botc-encrypt.mjs --verify [--out assets/botc/secret.json]
//
// The token and passcode are read interactively (masked). Nothing is accepted on argv so the
// secrets never land in shell history. When stdin is not a TTY (tests), lines are read plainly:
// token, passcode, passcode again.
//
// Scheme (matches assets/js/botc.js): PBKDF2-SHA256(passcode, salt, iterations) -> AES-256-GCM key;
// ciphertext = AES-GCM(iv, key, utf8(token)), tag appended (WebCrypto default).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

const args = parseArgs(process.argv.slice(2));
const OUT = args.out || 'assets/botc/secret.json';
const MIN_PASSCODE = 20;
let pipedLines = null;

main().catch((e) => {
  console.error('error:', e.message);
  process.exit(1);
});

async function main() {
  if (args.verify) return verify();
  const owner = args.owner || 'Aaryan-Patel-2001';
  const repo = args.repo || 'botc-data';
  const path = args.path || 'games.json';
  const branch = args.branch || 'main';
  const iterations = Number(args.iterations || 600000);
  if (!Number.isInteger(iterations) || iterations < 100000) throw new Error('--iterations must be >= 100000');
  if (args.expires && !/^\d{4}-\d{2}-\d{2}$/.test(args.expires)) throw new Error('--expires must be YYYY-MM-DD');

  const token = (await ask('GitHub fine-grained token: ')).trim();
  if (!token) throw new Error('empty token');
  const pass1 = await ask(`Passcode (min ${MIN_PASSCODE} chars): `);
  if (pass1.length < MIN_PASSCODE) throw new Error(`passcode must be at least ${MIN_PASSCODE} characters`);
  const pass2 = await ask('Passcode again: ');
  if (pass1 !== pass2) throw new Error('passcodes do not match');

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass1, salt, iterations);
  const ciphertext = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(token)));

  const secret = {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: b64(salt),
    iv: b64(iv),
    ciphertext: b64(ciphertext),
    owner,
    repo,
    path,
    branch,
  };
  if (args.expires) secret.expiresAt = args.expires;

  // Self-test before writing anything.
  const roundTrip = await decrypt(secret, pass1);
  if (roundTrip !== token) throw new Error('self-test failed: decrypted token does not match');

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(secret, null, 2) + '\n');
  console.log(`wrote ${OUT} (self-test OK, ${iterations} PBKDF2 iterations, repo ${owner}/${repo})`);
}

async function verify() {
  const secret = JSON.parse(readFileSync(OUT, 'utf8'));
  const pass = await ask('Passcode: ');
  try {
    const token = await decrypt(secret, pass);
    console.log(`OK (token decrypts, ${token.length} chars, repo ${secret.owner}/${secret.repo})`);
  } catch {
    console.log('WRONG passcode');
    process.exit(2);
  }
}

async function deriveKey(passcode, salt, iterations) {
  const base = await subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function decrypt(secret, passcode) {
  const key = await deriveKey(passcode, unb64(secret.salt), secret.iterations);
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(secret.iv) }, key, unb64(secret.ciphertext));
  return dec.decode(plain);
}

function b64(bytes) {
  return Buffer.from(bytes).toString('base64');
}
function unb64(s) {
  return new Uint8Array(Buffer.from(s, 'base64'));
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    const k = a.slice(2);
    if (k === 'verify') out.verify = true;
    else out[k] = argv[++i];
  }
  return out;
}

// Masked prompt on a TTY (raw mode, nothing echoed); plain line read otherwise (stdin read once and dequeued).
function ask(question) {
  if (!process.stdin.isTTY) {
    if (!pipedLines) pipedLines = readFileSync(0, 'utf8').split('\n');
    return Promise.resolve(pipedLines.shift() ?? '');
  }
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let buf = '';
    const done = (value) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stdout.write('\n');
      resolve(value);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return done(buf);
        if (ch === '\u0003') { process.stdout.write('\n'); process.exit(130); }
        if (ch === '\u007f' || ch === '\b') { buf = buf.slice(0, -1); continue; }
        if (ch < ' ') continue; // ignore other control characters
        buf += ch;
      }
    };
    stdin.on('data', onData);
  });
}
