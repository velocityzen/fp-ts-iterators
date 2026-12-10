import { describe, expect, test, vi } from "vitest";
import { Timers, macrotaskOf } from "../lib/internalReduce";

// MM-1285: a parallel fold waits for a macrotask every YIELD_EVERY pulls.
// These pin down that each scheduler it can pick runs its callback in a later
// macrotask, never in the microtask queue it is meant to let drain.

/**
 * How many steps of an unbroken chain of microtasks had run when the
 * scheduled callback ran: a macrotask runs only once the whole chain is done.
 */
async function stepsBeforeCallback(
  schedule: (callback: () => void) => void,
): Promise<number> {
  const steps = 1000;
  let done = 0;
  let atCallback = -1;
  const ran = new Promise<void>((resolve) => {
    schedule(() => {
      atCallback = done;
      resolve();
    });
  });
  for (let k = 0; k < steps; k++) {
    await Promise.resolve();
    done++;
  }
  await ran;
  return atCallback;
}

const messageChannel = globalThis.MessageChannel as unknown as NonNullable<
  Timers["MessageChannel"]
>;

describe("macrotaskOf", () => {
  test("uses setImmediate when the runtime has it", async () => {
    const timers = {
      setImmediate: vi.fn((callback: () => void) => setImmediate(callback)),
      MessageChannel: messageChannel,
      setTimeout: vi.fn((callback: () => void, ms: number) =>
        setTimeout(callback, ms),
      ),
    };

    expect(await stepsBeforeCallback(macrotaskOf(timers))).toBe(1000);
    expect(timers.setImmediate).toHaveBeenCalledOnce();
    expect(timers.setTimeout).not.toHaveBeenCalled();
  });

  test("falls back to a MessageChannel message", async () => {
    const timers = {
      MessageChannel: messageChannel,
      setTimeout: vi.fn((callback: () => void, ms: number) =>
        setTimeout(callback, ms),
      ),
    };

    expect(await stepsBeforeCallback(macrotaskOf(timers))).toBe(1000);
    expect(timers.setTimeout).not.toHaveBeenCalled();
  });

  test("falls back to setTimeout", async () => {
    const timers = {
      setTimeout: vi.fn((callback: () => void, ms: number) =>
        setTimeout(callback, ms),
      ),
    };

    expect(await stepsBeforeCallback(macrotaskOf(timers))).toBe(1000);
    expect(timers.setTimeout).toHaveBeenCalledWith(expect.any(Function), 0);
  });

  test("throws without any scheduler", () => {
    expect(() => macrotaskOf({})).toThrow(/no macrotask scheduler/);
  });
});
