import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createMockSupabaseServer, DEFAULT_MOCK_SUPABASE_PORT } from './mockSupabaseServer.mjs';

const require = createRequire(import.meta.url);
const nextBin = require.resolve('next/dist/bin/next');

const NEXT_PORT = Number(process.env.E2E_PORT || 3100);
const MOCK_PORT = Number(process.env.MOCK_SUPABASE_PORT || DEFAULT_MOCK_SUPABASE_PORT);

const e2eEnv = {
  ...process.env,
  HOSTNAME: '127.0.0.1',
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'e2e-anon-key',
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${NEXT_PORT}`,
  NEXT_PUBLIC_AI_MODE: 'mock',
  NEXT_DIST_DIR: '.next-e2e',
  OPENAI_API_KEY: '',
};

function runNext(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, ...args], {
      stdio: 'inherit',
      env,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`next ${args.join(' ')} exited with code ${code}`));
    });
  });
}

async function main() {
  const mockServer = createMockSupabaseServer();
  await new Promise((resolve, reject) => {
    mockServer.once('error', reject);
    mockServer.listen(MOCK_PORT, '127.0.0.1', () => resolve());
  });
  console.log(`[e2e] Mock Supabase listening on http://127.0.0.1:${MOCK_PORT}`);

  const useDev = process.env.E2E_DEV === '1';
  if (!useDev) {
    console.log('[e2e] Building isolated Next.js bundle in .next-e2e...');
    const tsconfigPath = path.resolve(process.cwd(), 'tsconfig.json');
    const originalTsconfig = await fs.readFile(tsconfigPath, 'utf8').catch(() => null);
    try {
      await runNext(['build'], e2eEnv);
    } finally {
      // Prevent Next.js distDir changes from adding `.next-e2e/types` into tracked tsconfig.json
      if (originalTsconfig !== null) {
        const updatedTsconfig = await fs.readFile(tsconfigPath, 'utf8').catch(() => null);
        if (updatedTsconfig !== null && updatedTsconfig !== originalTsconfig) {
          await fs.writeFile(tsconfigPath, originalTsconfig, 'utf8');
        }
      }
    }
  }

  const nextArgs = useDev
    ? ['dev', '-H', '127.0.0.1', '-p', String(NEXT_PORT)]
    : ['start', '-H', '127.0.0.1', '-p', String(NEXT_PORT)];

  console.log(`[e2e] Starting Next.js on http://127.0.0.1:${NEXT_PORT}...`);
  const nextProc = spawn(process.execPath, [nextBin, ...nextArgs], {
    stdio: 'inherit',
    env: e2eEnv,
  });

  const shutdown = () => {
    if (!nextProc.killed) {
      nextProc.kill();
    }
    mockServer.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  nextProc.on('exit', (code) => {
    mockServer.close(() => process.exit(code ?? 0));
  });
}

main().catch((err) => {
  console.error('[e2e] Failed to start E2E stack:', err);
  process.exit(1);
});
