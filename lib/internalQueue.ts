/**
 * A first-in, first-out queue whose `shift` takes constant time.
 *
 * @internal
 */
export class Queue<A> {
  private items: Array<A | undefined> = [];
  private head = 0;

  get length(): number {
    return this.items.length - this.head;
  }

  push(a: A): void {
    this.items.push(a);
  }

  /** The oldest item. Call only when `length > 0`. */
  peek(): A {
    return this.items[this.head] as A;
  }

  /** Takes the oldest item. Call only when `length > 0`. */
  shift(): A {
    const a = this.items[this.head] as A;
    // let the item go
    this.items[this.head] = undefined;
    this.head++;
    if (this.head === this.items.length) {
      this.items = [];
      this.head = 0;
    } else if (this.head >= 1024 && this.head * 2 >= this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return a;
  }
}

/** Something to read from, with a limit on its reads in flight. */
export interface Readable {
  /** Its age: lower is older. No two in one `WithRoom` share a number. */
  readonly order: number;
  /** Reads in flight. */
  reading: number;
  /** Reads it may have in flight, 0 once its end was seen. */
  allowed: number;
  /** Is it in the heap of `WithRoom`? Only `WithRoom` writes this. */
  isListed: boolean;
}

/**
 * Finds the oldest item with room for one more read, without a look at all
 * the others. A heap by age, so `add` and `oldest` take time that grows with
 * the logarithm of the number of items in it.
 *
 * An item that has no room left stays in the heap until `oldest` finds it in
 * first place, so nothing has to tell the heap about it. A user that lists
 * new items without end must call `oldest` in between, or the heap grows.
 *
 * @internal
 */
export class WithRoom<A extends Readable> {
  // each item is older than the two at twice its index plus 1 and plus 2
  private readonly heap: A[] = [];

  /** Call when an item is new, and when a read on it finished. */
  add(a: A): void {
    if (a.isListed || a.reading >= a.allowed) {
      return;
    }

    a.isListed = true;
    let i = this.heap.length;
    this.heap.push(a);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.heap[parent].order < a.order) {
        break;
      }
      this.heap[i] = this.heap[parent];
      i = parent;
    }
    this.heap[i] = a;
  }

  /** The oldest item with room. It stays in the heap. */
  oldest(): A | undefined {
    while (this.heap.length > 0) {
      const a = this.heap[0];
      if (a.reading < a.allowed) {
        return a;
      }
      a.isListed = false;
      this.removeFirst();
    }
    return undefined;
  }

  private removeFirst(): void {
    const last = this.heap.pop();
    const length = this.heap.length;
    if (last === undefined || length === 0) {
      return;
    }

    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (
        child + 1 < length &&
        this.heap[child + 1].order < this.heap[child].order
      ) {
        child++;
      }
      if (child >= length || last.order < this.heap[child].order) {
        break;
      }
      this.heap[i] = this.heap[child];
      i = child;
    }
    this.heap[i] = last;
  }
}
