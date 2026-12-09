import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CLIENT_DIR, CLIENT_INDEX_HTML } from '../backend/src/config/paths.js';

function resolveNpmCliPath() {
  const candidates = [
    process.env.npm_execpath,
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js'),
  ];
  return candidates.find((p) => p && /\.(c|m)?js$/i.test(p) && fs.existsSync(p)) || null;
}

function getNpmInvocation(args) {
  const npmCli = resolveNpmCliPath();
  if (npmCli) {
    return { command: process.execPath, args: [npmCli, ...args] };
  }
  if (process.platform === 'win32') {
    return { command: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', 'npm', ...args] };
  }
  return { command: 'npm', args };
}

function runCommand(command, args, { cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: 'inherit',
      shell: false,
    });

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command "${path.basename(command)} ${args.join(' ')}" exited with code ${code}`));
    });
  });
}

export async function buildClient({ force = true, skipInstallIfPresent = false } = {}) {
  if (!fs.existsSync(path.join(CLIENT_DIR, 'package.json'))) {
    throw new Error(`Client package.json not found at ${CLIENT_DIR}`);
  }

  if (!force && fs.existsSync(CLIENT_INDEX_HTML)) {
    return { built: false, skipped: true };
  }

  const vitePkg = path.join(CLIENT_DIR, 'node_modules', 'vite', 'package.json');
  const reactPkg = path.join(CLIENT_DIR, 'node_modules', 'react', 'package.json');
  const depsReady = fs.existsSync(vitePkg) && fs.existsSync(reactPkg);

  if (!skipInstallIfPresent || !depsReady) {
    // Ensure Vite and React plugins install even when Hostinger sets NODE_ENV=production
    const installEnv = {
      ...process.env,
      NODE_ENV: 'development',
      npm_config_omit: '',
      SBL_BUILDING_CLIENT: '1',
    };
    delete installEnv.npm_config_production;

    const installCmd = getNpmInvocation(['install', '--include=dev', '--no-audit', '--no-fund']);
    await runCommand(installCmd.command, installCmd.args, { cwd: CLIENT_DIR, env: installEnv });
  }

  const buildEnv = {
    ...process.env,
    NODE_ENV: 'production',
    SBL_BUILDING_CLIENT: '1',
  };

  const buildCmd = getNpmInvocation(['run', 'build']);
  await runCommand(buildCmd.command, buildCmd.args, { cwd: CLIENT_DIR, env: buildEnv });

  if (!fs.existsSync(CLIENT_INDEX_HTML)) {
    throw new Error(`Client build completed but ${CLIENT_INDEX_HTML} was not created.`);
  }

  return { built: true, skipped: false };
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  if (process.env.SKIP_CLIENT_BUILD === '1' || process.env.SBL_BUILDING_CLIENT === '1') {
    process.exit(0);
  }

  buildClient({ force: true })
    .then(() => {
      console.log(`[SBL] Frontend bundle verified at ${CLIENT_INDEX_HTML}`);
    })
    .catch((err) => {
      console.error('[SBL] Frontend build failed:', err.message);
      process.exit(1);
    });
}
