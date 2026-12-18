import {
  AGAIN_MINUTES,
  describeDue,
  MIN_EASE,
  NEW_REVIEW_STATE,
  nextReview,
} from "./schedule";

const DAY = 86_400_000;
const now = 1_000_000_000_000;

describe("nextReview", () => {
  it("spaces a word known each time: 1 day, 3 days, then by its ease", () => {
    const a = nextReview(NEW_REVIEW_STATE, "good", now);
    expect(a.dueAt).toBe(now + DAY);
    const b = nextReview(a, "good", now);
    expect(b.intervalDays).toBe(3);
    const c = nextReview(b, "good", now);
    expect(c.intervalDays).toBe(8);
    expect(c.reps).toBe(3);
  });

  it("brings a missed word back in minutes and starts it over", () => {
    const known = nextReview(
      nextReview(NEW_REVIEW_STATE, "good", now),
      "good",
      now,
    );
    const missed = nextReview(known, "again", now);
    expect(missed.dueAt).toBe(now + AGAIN_MINUTES * 60_000);
    expect(missed.reps).toBe(0);
    expect(missed.lapses).toBe(1);
    expect(missed.ease).toBeCloseTo(2.3);
    expect(nextReview(missed, "good", now).intervalDays).toBe(1);
  });

  it("does not count a miss on a new word as forgetting it", () => {
    expect(nextReview(NEW_REVIEW_STATE, "again", now).lapses).toBe(0);
  });

  it("never lets the ease drop under its floor", () => {
    let s = NEW_REVIEW_STATE;
    for (let i = 0; i < 20; i++) s = nextReview(s, "again", now);
    expect(s.ease).toBe(MIN_EASE);
  });
});

describe("describeDue", () => {
  it("says when the word comes back", () => {
    expect(describeDue(null, now)).toBe("para repasar");
    expect(describeDue(now - 1, now)).toBe("para repasar");
    expect(describeDue(now + 3_600_000, now)).toBe("hoy");
    expect(describeDue(now + DAY, now)).toBe("mañana");
    expect(describeDue(now + 8 * DAY, now)).toBe("en 8 días");
    expect(describeDue(now + 65 * DAY, now)).toBe("en 2 meses");
  });
});
