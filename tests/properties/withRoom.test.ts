import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { expect, test } from "vitest";
import { type Readable, WithRoom } from "../../lib/internalQueue";

// flatMap asks `WithRoom` which inner iterable to read next. The answer must
// be the one a look at all of them gives: the oldest with room.

const steps = ["open", "start", "value", "error", "end"] as const;

// mostly short, and long enough for a heap several levels deep
const runs = gs.oneOf(
  gs.arrays(gs.sampledFrom(steps), { maxSize: 20 }),
  gs.arrays(gs.sampledFrom(steps), { minSize: 21, maxSize: 300 }),
);

const oldestOf = (items: ReadonlyArray<Readable>): Readable | undefined =>
  items
    .filter((item) => item.reading < item.allowed)
    .sort((a, b) => a.order - b.order)
    .at(0);

test("WithRoom finds the oldest item with room, as a look at all of them does", () => {
  hegel.test((tc) => {
    const withRoom = new WithRoom<Readable>();
    const items: Readable[] = [];
    // items can be added out of order: with keepOrder an inner iterable is
    // as old as its source element, whose read can finish after later ones
    const orders = tc.draw(
      gs.arrays(gs.integers({ minValue: 0, maxValue: 10_000 }), {
        maxSize: 60,
        unique: true,
      }),
      "orders",
    );

    for (const step of tc.draw(runs, "steps")) {
      const busy = items.filter((item) => item.reading > 0);

      if (step === "open") {
        const order = orders.pop();
        if (order !== undefined) {
          const item = { order, reading: 0, allowed: 1, isListed: false };
          items.push(item);
          withRoom.add(item);
        }
      } else if (step === "start") {
        const oldest = withRoom.oldest();
        expect(oldest).toBe(oldestOf(items));
        if (oldest !== undefined) {
          oldest.reading++;
        }
      } else if (busy.length > 0) {
        const item = tc.draw(gs.sampledFrom(busy), "read that finished");
        item.reading--;
        if (step === "end") {
          item.allowed = 0;
        } else if (step === "value" && item.allowed > 0) {
          item.allowed++;
        }
        withRoom.add(item);
      }
    }

    expect(withRoom.oldest()).toBe(oldestOf(items));
  });
});
