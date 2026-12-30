// The clasp's gate. Press it and it swings open, let go and its spring snaps it shut.
import type { Vec } from "./physics";

export const PIN: Vec = [-2.135, -2.08, 0]; // what it turns on, as in models/keychain.py
const OPEN = 0.44; // radians
const SPRING = 60; // how fast it is thrown shut
const BOUNCE = 0.25;

export class Gate {
  angle = 0;
  private speed = 0;
  private pressed = false;
  private opening = false; // a quick tap still opens it all the way

  press() {
    this.pressed = this.opening = true;
  }

  release() {
    this.pressed = false;
  }

  shut() {
    this.pressed = this.opening = false;
    this.angle = this.speed = 0;
  }

  get moving() {
    return this.pressed ? OPEN - this.angle > 0.001 : this.opening || this.angle > 0;
  }

  // Returns how hard it hit the clasp, if it did.
  run(seconds: number) {
    let hit = 0;
    const steps = Math.ceil(seconds * 500);
    for (let i = 0; i < steps && this.moving; i++) {
      if (!this.pressed && this.angle > OPEN * 0.95) this.opening = false;
      const push = this.opening ? (OPEN - this.angle) * 2500 - this.speed * 100 : -SPRING;
      this.speed += (push * seconds) / steps;
      this.angle += (this.speed * seconds) / steps;
      if (this.angle > 0) continue;
      hit = Math.max(hit, -this.speed);
      this.angle = 0;
      this.speed = this.speed < -1 ? -this.speed * BOUNCE : 0;
      if (this.speed) this.angle = 1e-4; // still on its way back up
    }
    return hit;
  }
}
