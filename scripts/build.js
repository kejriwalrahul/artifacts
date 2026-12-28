// Builds every workspace artifact into dist/<name>/ and adds the shared landing page.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync } from 'node:fs';

const { workspaces } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const dist = new URL('../dist/', import.meta.url);

rmSync(dist, { recursive: true, force: true });
for (const workspace of workspaces) {
  execFileSync('npm', ['run', 'build', '--workspace', workspace], { stdio: 'inherit' });
}
cpSync(new URL('../site/', import.meta.url), dist, { recursive: true });
