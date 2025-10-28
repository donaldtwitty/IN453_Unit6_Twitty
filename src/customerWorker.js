// src/customerWorker.js
import { parentPort, workerData } from 'node:worker_threads';

const {
  id,
  itemsParam,
  policyMin,
  policyMax,
  simScaleMs,
  seed
} = workerData;

let state = {
  startTime: performance.now(),
  acquireTime: null,
  releaseTime: null,
  items: 0,
  waitTime: 0,
  usageTime: 0
};

// Simple seedable RNG (duplicate of main's LCG for isolation)
class RNG {
  constructor(seed = Date.now()) {
    this.m = 0x80000000;
    this.a = 1103515245;
    this.c = 12345;
    this.state = (seed >>> 0) || 1;
  }
  nextInt() {
    this.state = (this.a * this.state + this.c) % this.m;
    return this.state;
  }
  nextFloat() {
    return this.nextInt() / (this.m - 1);
  }
  randint(min, max) {
    return Math.floor(this.nextFloat() * (max - min + 1)) + min;
  }
}
const rng = new RNG(seed + id);

function sleep(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function run() {
  // Determine items count
  const items = itemsParam === 0 ? rng.randint(policyMin, policyMax) : itemsParam;
  state.items = items;

  // Request a room
  parentPort.postMessage({ type: 'request', id });

  // Wait for grant
  await new Promise(resolve => {
    const handler = (msg) => {
      if (msg && msg.type === 'grant' && msg.id === id) {
        parentPort.off('message', handler);
        state.acquireTime = performance.now();
        state.waitTime = state.acquireTime - state.startTime;
        resolve();
      }
    };
    parentPort.on('message', handler);
  });

  // Use the room: each item takes 1-3 minutes
  const useStart = performance.now();
  for (let i = 0; i < items; i++) {
    const minutes = rng.randint(1, 3);
    await sleep(minutes * simScaleMs);
  }
  const useEnd = performance.now();
  state.usageTime = useEnd - useStart;
  state.releaseTime = performance.now();

  // Release room
  parentPort.postMessage({ type: 'release', id, result: state });
}

run().catch(err => {
  parentPort.postMessage({ type: 'error', id, error: String(err) });
});
