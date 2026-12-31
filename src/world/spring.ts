/** Something soft on something hard. It comes back, and goes a little too far. */
export class Spring {
  value: number;
  speed = 0;
  private readonly pull: number;
  private readonly calm: number;

  constructor(pull: number, calm: number, value = 0) {
    this.pull = pull;
    this.calm = calm;
    this.value = value;
  }

  update(goal: number, delta: number) {
    const step = Math.min(delta, 0.033);
    this.speed += (goal - this.value) * this.pull * step;
    this.speed *= Math.exp(-this.calm * step);
    this.value += this.speed * step;
    return this.value;
  }

  push(speed: number) {
    this.speed += speed;
  }
}
