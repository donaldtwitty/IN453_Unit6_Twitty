// src/runScenario.js
// Node.js simulation entrypoint (JS course version).
// Usage:
//   node src/runScenario.js --customers 20 --rooms 3 --items 0 --seed 42
//
// Items: 0 => random [1..policyMax]; 1..20 => fixed load test

import { Worker } from 'node:worker_threads';
import { DressingRooms, RNG } from './dressingRooms.js';

// very small CLI parse
function parseArgs(argv) {
  const out = { customers: null, rooms: null, items: 0, seed: null, policyMax: 6 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i+1];
    if (k === '--customers') out.customers = Number(v);
    if (k === '--rooms') out.rooms = Number(v);
    if (k === '--items') out.items = Number(v);
    if (k === '--seed') out.seed = Number(v);
    if (k === '--policy_max_items') out.policyMax = Number(v);
  }
  return out;
}

function fmt(n) {
  return Number(n).toFixed(3);
}

export async function runScenario({ customers, rooms, items, policyMax = 6, seed = null, simScaleMs = 100 }) {
  if (seed == null) seed = Date.now();
  const rng = new RNG(seed);
  const policyMin = 1;

  const dressingRooms = new DressingRooms(rooms);

  let completed = 0;
  const results = [];
  const start = performance.now();

  // We'll map worker by id for messaging
  const workers = new Map();

  function grantIfPossible() {
    // No-op here; granting is triggered by request handler below.
  }

  const onMessageFactory = (id, worker) => async (msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'request') {
      // Acquire room and then grant
      await dressingRooms.requestRoom();
      worker.postMessage({ type: 'grant', id });
    } else if (msg.type === 'release') {
      // Release room and store result
      dressingRooms.releaseRoom();
      results.push(msg.result);
      completed += 1;
      if (completed === customers) {
        // All done
        const end = performance.now();
        summarize({ start, end, results, customers, rooms, items, policyMax });
      }
    } else if (msg.type === 'error') {
      console.error(`Worker ${id} error:`, msg.error);
      completed += 1;
    }
  };

  // Spawn workers
  for (let i = 1; i <= customers; i++) {
    const w = new Worker(new URL('./customerWorker.js', import.meta.url), {
      workerData: {
        id: i,
        itemsParam: items,
        policyMin,
        policyMax,
        simScaleMs,
        seed
      }
    });
    workers.set(i, w);
    const handler = onMessageFactory(i, w);
    w.on('message', handler);
    w.on('error', (e) => {
      console.error('Worker error', e);
    });
    w.on('exit', (code) => {
      if (code !== 0) {
        console.error(`Worker ${i} exited with code ${code}`);
      }
    });
  }
}

function summarize({ start, end, results, customers, rooms, items, policyMax }) {
  const elapsed = (end - start) / 1000.0;
  const n = results.length || 1;
  const avg = (arr) => arr.reduce((a,b)=>a+b,0) / (arr.length || 1);
  const median = (arr) => {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a,b)=>a-b);
    const m = Math.floor(s.length/2);
    return s.length % 2 ? s[m] : (s[m-1] + s[m]) / 2;
  };

  const itemsArr = results.map(r => r.items);
  const waitArr = results.map(r => r.waitTime/1000.0);
  const usageArr = results.map(r => r.usageTime/1000.0);

  console.log("=== Scenario Summary (JS) ===");
  console.log(`Customers: ${customers} | Rooms: ${rooms} | Items param: ${items} (0=random up to ${policyMax})`);
  console.log(`Elapsed (s): ${fmt(elapsed)}`);
  console.log(`Average items: ${fmt(avg(itemsArr))}`);
  console.log(`Average room usage time (s): ${fmt(avg(usageArr))}`);
  console.log(`Average wait time for room (s): ${fmt(avg(waitArr))}`);
  console.log(`Median wait (s): ${fmt(median(waitArr))} | Max wait (s): ${fmt(Math.max(...waitArr, 0))}`);
  console.log(`Median usage (s): ${fmt(median(usageArr))} | Max usage (s): ${fmt(Math.max(...usageArr, 0))}`);
}

if (process.argv[1] && process.argv[1].endsWith('runScenario.js')) {
  const args = parseArgs(process.argv);
  if (args.customers == null || args.rooms == null) {
    console.error("Usage: node src/runScenario.js --customers <N> --rooms <R> --items <0|1..20> [--seed <int>] [--policy_max_items <int>]");
    process.exit(1);
  }
  runScenario({ customers: args.customers, rooms: args.rooms, items: args.items, policyMax: args.policyMax, seed: args.seed })
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}
