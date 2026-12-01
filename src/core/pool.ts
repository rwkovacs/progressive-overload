/** Recycles short-lived objects (plates, particles) so the hot loop doesn't churn the GC. */
export class Pool<T> {
  private readonly free: T[] = [];

  constructor(private readonly create: () => T) {}

  acquire(): T {
    return this.free.pop() ?? this.create();
  }

  release(item: T): void {
    this.free.push(item);
  }

  get available(): number {
    return this.free.length;
  }
}
