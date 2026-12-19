/** A damped spring. Everything that moves on the stage is one of these: an interaction only
    moves `target`, and the value retargets from wherever it is. Nothing is queued. */
export class Spring {
  velocity = 0;
  target: number;
  constructor(public value: number, public stiffness: number, public damping: number) { this.target = value; }
  step(dt: number): void {
    const c = 2 * Math.sqrt(this.stiffness) * this.damping;
    this.velocity += (-this.stiffness * (this.value - this.target) - c * this.velocity) * dt;
    this.value += this.velocity * dt;
  }
  snap(): void { this.value = this.target; this.velocity = 0; }
  /** Jump to a value and stay there. */
  set(value: number): void { this.value = this.target = value; this.velocity = 0; }
  get busy(): boolean { return Math.abs(this.value - this.target) > 0.0006 || Math.abs(this.velocity) > 0.004; }
}

/** Owns a group of springs so they can be stepped and settled together. */
export class SpringSet {
  private readonly springs: Spring[] = [];
  add(value: number, stiffness: number, damping: number): Spring {
    const spring = new Spring(value, stiffness, damping);
    this.springs.push(spring);
    return spring;
  }
  step(dt: number): void { for (const spring of this.springs) spring.step(dt); }
  snap(): void { for (const spring of this.springs) spring.snap(); }
  get busy(): boolean { return this.springs.some(spring => spring.busy); }
}

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
