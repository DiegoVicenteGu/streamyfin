import { afterFailure, MAX_QUEUE_ATTEMPTS } from "./policy";

describe("afterFailure", () => {
  it("stops the whole queue when offline or the key is wrong", () => {
    expect(afterFailure("retry", 0)).toBe("stop");
    expect(afterFailure("key", 5)).toBe("stop");
  });

  it("keeps a failing request until its last attempt", () => {
    expect(afterFailure("other", 0)).toBe("keep");
    expect(afterFailure("refused", MAX_QUEUE_ATTEMPTS - 1)).toBe("drop");
  });
});
