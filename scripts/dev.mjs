import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const python = process.platform === 'win32'
  ? path.join(root, 'ai-service', '.venv', 'Scripts', 'python.exe')
  : path.join(root, 'ai-service', '.venv', 'bin', 'python');

if (!fs.existsSync(python)) {
  console.error('Python venv not found at ai-service/.venv');
  console.error('Create it with: python -m venv ai-service/.venv && ai-service/.venv/bin/pip install -r ai-service/requirements.txt');
  process.exit(1);
}

const children = [];

function run(command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  children.push(child);
  child.on('exit', (code) => {
    if (code) console.error(`${path.basename(cwd)} exited with ${code}`);
  });
}

run(python, ['-m', 'uvicorn', 'app.main:app', '--host', '0.0.0.0', '--port', '4319'], path.join(root, 'ai-service'));
run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev'], path.join(root, 'server'));
run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev'], path.join(root, 'client'));

function stop() {
  for (const child of children) child.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
