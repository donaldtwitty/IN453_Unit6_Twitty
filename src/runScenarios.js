// src/runScenarios.js
// Runs the three required scenarios and writes CSV and log files.
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';

const outDir = path.resolve('outputs');
fs.mkdirSync(outDir, { recursive: true });

const scenarios = [
  { customers: 10, rooms: 3, items: 0, seed: 42 },
  { customers: 20, rooms: 3, items: 0, seed: 43 },
  { customers: 20, rooms: 3, items: 0, seed: 44 }
];

const csvPath = path.join(outDir, 'scenario_results.csv');
const logPath = path.join(outDir, 'run_log.txt');

const header = [
  'customers','rooms','items_param','avg_items','elapsed_s','avg_usage_s','median_usage_s','max_usage_s','avg_wait_s','median_wait_s','max_wait_s'
].join(',') + '\n';

fs.writeFileSync(csvPath, header, 'utf8');
fs.writeFileSync(logPath, '', 'utf8');

function parseSummary(stdout) {
  const out = { };
  const lines = stdout.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (const ln of lines) {
    if (ln.startsWith('Elapsed (s):')) out.elapsed_s = Number(ln.split(':')[1].trim());
    else if (ln.startsWith('Average items:')) out.avg_items = Number(ln.split(':')[1].trim());
    else if (ln.startsWith('Average room usage time (s):')) out.avg_usage_s = Number(ln.split(':')[1].trim());
    else if (ln.startsWith('Average wait time for room (s):')) out.avg_wait_s = Number(ln.split(':')[1].trim());
    else if (ln.includes('Median wait (s):') && ln.includes('| Max wait (s):')) {
      const parts = ln.replace('Median wait (s):','').split('|');
      out.median_wait_s = Number(parts[0].trim());
      out.max_wait_s = Number(parts[1].split(':')[1].trim());
    } else if (ln.includes('Median usage (s):') && ln.includes('| Max usage (s):')) {
      const parts = ln.replace('Median usage (s):','').split('|');
      out.median_usage_s = Number(parts[0].trim());
      out.max_usage_s = Number(parts[1].split(':')[1].trim());
    }
  }
  return out;
}

async function runOne({ customers, rooms, items, seed }) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, ['src/runScenario.js', '--customers', String(customers), '--rooms', String(rooms), '--items', String(items), '--seed', String(seed)], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    let err = '';
    p.stdout.on('data', d => out += d.toString());
    p.stderr.on('data', d => err += d.toString());
    p.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(err || `Exited ${code}`));
      } else {
        resolve({ stdout: out, stderr: err });
      }
    });
  });
}

(async function main() {
  for (const s of scenarios) {
    try {
      const { stdout, stderr } = await runOne(s);
      fs.appendFileSync(logPath, `# Scenario customers=${s.customers}, rooms=${s.rooms}, items=${s.items}, seed=${s.seed}\n${stdout}\n${stderr}\n`, 'utf8');
      const summary = parseSummary(stdout);
      const row = [
        s.customers, s.rooms, s.items,
        summary.avg_items ?? '',
        summary.elapsed_s ?? '',
        summary.avg_usage_s ?? '',
        summary.median_usage_s ?? '',
        summary.max_usage_s ?? '',
        summary.avg_wait_s ?? '',
        summary.median_wait_s ?? '',
        summary.max_wait_s ?? ''
      ].join(',') + '\n';
      fs.appendFileSync(csvPath, row, 'utf8');
    } catch (e) {
      fs.appendFileSync(logPath, `# Scenario failed: ${JSON.stringify(s)}\n${String(e)}\n`, 'utf8');
    }
  }
  console.log('Wrote:', csvPath);
  console.log('Log  :', logPath);
})();
