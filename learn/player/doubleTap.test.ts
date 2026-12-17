import { createDoubleTapDetector } from "./doubleTap";

const setup = () => {
  let t = 0;
  const timers: { fn: () => void; at: number; id: number }[] = [];
  let nextId = 1;
  const calls: string[] = [];
  const d = createDoubleTapDetector({
    delay: 300,
    onSingle: () => calls.push("single"),
    onDouble: (side, n) => calls.push(`${side}${n}`),
    now: () => t,
    schedule: (fn, ms) => {
      const id = nextId++;
      timers.push({ fn, at: t + ms, id });
      return id;
    },
    cancel: (id) => {
      const i = timers.findIndex((x) => x.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  const advance = (ms: number) => {
    t += ms;
    for (const x of [...timers]) {
      if (x.at <= t) {
        timers.splice(timers.indexOf(x), 1);
        x.fn();
      }
    }
  };
  return { d, calls, advance };
};

describe("double tap detector", () => {
  it("single tap fires after the delay", () => {
    const { d, calls, advance } = setup();
    d.tap("left");
    expect(calls).toEqual([]);
    advance(300);
    expect(calls).toEqual(["single"]);
  });

  it("two quick taps on one side seek, without toggling", () => {
    const { d, calls, advance } = setup();
    d.tap("right");
    advance(150);
    d.tap("right");
    advance(1000);
    expect(calls).toEqual(["right1"]);
  });

  it("a streak keeps adding steps, then a later tap is single again", () => {
    const { d, calls, advance } = setup();
    d.tap("left");
    advance(100);
    d.tap("left");
    advance(200);
    d.tap("left");
    advance(250);
    d.tap("left");
    advance(1000);
    d.tap("left");
    advance(400);
    expect(calls).toEqual(["left1", "left2", "left3", "single"]);
  });

  it("taps on different halves are two single taps", () => {
    const { d, calls, advance } = setup();
    d.tap("left");
    advance(100);
    d.tap("right");
    advance(400);
    expect(calls).toEqual(["single", "single"]);
  });

  it("slow taps are singles", () => {
    const { d, calls, advance } = setup();
    d.tap("right");
    advance(350);
    d.tap("right");
    advance(350);
    expect(calls).toEqual(["single", "single"]);
  });
});
