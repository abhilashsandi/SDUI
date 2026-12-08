#!/usr/bin/env node
/*
 * The whole load test: starts the load-balanced stack, drives it with k6, samples container CPU,
 * writes load/results/<label>.json and stops the stack.
 *
 *   node load/run.mjs [--replicas 2] [--rate 1000] [--duration 120] [--warmup 30]
 *                     [--rolling-restart] [--label name] [--no-build] [--keep]
 */
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem, type, release } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const { values: args } = parseArgs({
  options: {
    replicas: { type: 'string', default: '2' },
    rate: { type: 'string', default: '1000' },
    duration: { type: 'string', default: '120' },
    warmup: { type: 'string', default: '30' },
    'rolling-restart': { type: 'boolean', default: false },
    label: { type: 'string' },
    'no-build': { type: 'boolean', default: false },
    keep: { type: 'boolean', default: false },
  },
});
const label = args.label ?? `${args.replicas}-replicas-${args.rate}-rps`;
const env = { ...process.env, BFF_REPLICAS: args.replicas };
const compose = ['compose', '-f', 'infra/docker-compose.lb.yml'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs docker, showing its output. Resolves with the exit code. */
const docker = (argv) =>
  new Promise((resolve, reject) => {
    spawn('docker', argv, { cwd: root, env, stdio: 'inherit' })
      .on('error', reject)
      .on('exit', resolve);
  });
const output = async (argv) => (await run('docker', argv, { cwd: root, env })).stdout.trim();

/** CPU percent (100 = one core) and memory of this stack's containers, until stopped. */
function sampleStats() {
  const samples = {};
  let running = true;
  const done = (async () => {
    while (running) {
      const lines = await output(['stats', '--no-stream', '--format', '{{.Name}} {{.CPUPerc}} {{.MemUsage}}']);
      for (const line of lines.split('\n')) {
        const [name, cpu, memory] = line.split(' ');
        if (!name?.startsWith('sdui-lb-')) continue;
        const key = name.includes('-k6-') ? 'k6' : name.replace('sdui-lb-', '');
        (samples[key] ??= []).push({ cpu: Number.parseFloat(cpu), memory });
      }
      await sleep(3000);
    }
  })();
  return async () => {
    running = false;
    await done;
    return samples;
  };
}

/** Restarts each replica in turn, waiting until it is healthy before the next. */
async function rollingRestart() {
  const names = (await output([...compose, 'ps', '--format', '{{.Name}}', 'bff'])).split('\n');
  for (const name of names) {
    console.log(`\n>> restarting ${name}`);
    await output(['restart', name]);
    while ((await output(['inspect', '-f', '{{.State.Health.Status}}', name])) !== 'healthy') {
      await sleep(500);
    }
    console.log(`>> ${name} is healthy again`);
    // Time for the load balancer to take it back before the next one leaves.
    await sleep(3000);
  }
  return names.length;
}

const [caps] = readdirSync(new URL('../apps/bff/caps', import.meta.url));
let failed = true;
try {
  const build = args['no-build'] ? [] : ['--build'];
  if ((await docker([...compose, 'up', ...build, '-d', '--wait'])) !== 0) {
    throw new Error('the stack did not start');
  }
  const summaryFile = `results/${label}.k6.json`;
  mkdirSync(new URL('./results', import.meta.url), { recursive: true });
  const variables = {
    RATE: args.rate,
    DURATION_SEC: args.duration,
    WARMUP_SEC: args.warmup,
    CAPS: caps.replace('.json', ''),
    SUMMARY_FILE: `/load/${summaryFile}`,
  };
  const flags = Object.entries(variables).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
  const stopStats = sampleStats();
  const k6 = docker([...compose, 'run', '--rm', ...flags, 'k6', 'run', '--quiet', '/load/screens.js']);
  let restarted = 0;
  if (args['rolling-restart']) {
    // A third of the way into the measured part.
    await sleep((Number(args.warmup) + Number(args.duration) / 3) * 1000);
    restarted = await rollingRestart();
  }
  const code = await k6;
  const samples = await stopStats();

  const containers = Object.fromEntries(
    Object.entries(samples).map(([name, list]) => {
      // The busiest half of the samples: the rest are start-up, warm-up and wind-down.
      const busy = list.map((s) => s.cpu).sort((a, b) => b - a).slice(0, Math.ceil(list.length / 2));
      const average = busy.reduce((sum, cpu) => sum + cpu, 0) / busy.length;
      return [name, { cpuAvgBusy: Math.round(average), cpuMax: Math.round(busy[0]), memory: list.at(-1).memory }];
    }),
  );
  const report = {
    label,
    at: new Date().toISOString(),
    replicas: Number(args.replicas),
    restarted,
    machine: {
      cpu: cpus()[0].model.trim(),
      logicalCpus: cpus().length,
      ramGiB: Math.round(totalmem() / 2 ** 30),
      os: `${type()} ${release()}`,
      docker: JSON.parse(await output(['info', '--format', '{"version":"{{.ServerVersion}}","cpus":{{.NCPU}},"memBytes":{{.MemTotal}}}'])),
    },
    k6ExitCode: code,
    result: JSON.parse(readFileSync(new URL(`./${summaryFile}`, import.meta.url), 'utf8')),
    containers,
  };
  writeFileSync(new URL(`./results/${label}.json`, import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ containers, k6ExitCode: code }, null, 2));
  console.log(`\nWritten to load/results/${label}.json`);
  failed = code !== 0;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  if (!args.keep) await docker([...compose, 'down', '--remove-orphans']);
}
process.exit(failed ? 1 : 0);
