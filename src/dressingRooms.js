// src/dressingRooms.js
// Simple semaphore and room wrapper for Node.js

export class Semaphore {
  #count;
  #queue = [];
  constructor(count) {
    this.#count = count;
  }
  async acquire() {
    if (this.#count > 0) {
      this.#count -= 1;
      return;
    }
    return new Promise(resolve => this.#queue.push(resolve));
  }
  release() {
    const next = this.#queue.shift();
    if (next) next();
    else this.#count += 1;
  }
}

export class DressingRooms {
  constructor(numRooms) {
    this.sem = new Semaphore(numRooms);
  }
  async requestRoom() {
    await this.sem.acquire();
  }
  releaseRoom() {
    this.sem.release();
  }
}

// Simple seedable RNG (LCG) for reproducibility
export class RNG {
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
  // integer in [min, max]
  randint(min, max) {
    return Math.floor(this.nextFloat() * (max - min + 1)) + min;
  }
}
