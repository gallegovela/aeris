import { describe, expect, it } from "vitest";
import { achievementYear, inReviewScope, type ReviewOwner, type ReviewViewer } from "./achievements.js";

// Cubre: CA-LOG-04
describe("achievementYear", () => {
  it("cada día cuenta en su año natural", () => {
    expect(achievementYear("2026-12-31")).toBe(2026);
    expect(achievementYear("2027-01-01")).toBe(2027);
  });
});

// Cubre: CA-LOG-10, CA-LOG-17
describe("inReviewScope", () => {
  const owner: ReviewOwner = { membershipId: "titular", status: "active", courseIds: ["r1"] };
  const tutor: ReviewViewer = { membershipId: "tutor", asAdmin: false, courseIds: ["r1", "r2"] };
  const admin: ReviewViewer = { membershipId: "admin", asAdmin: true, courseIds: [] };

  it("el tutor alcanza a los residentes de sus cursos", () => {
    expect(inReviewScope(owner, tutor)).toBe(true);
    expect(inReviewScope({ ...owner, courseIds: ["r3"] }, tutor)).toBe(false);
    expect(inReviewScope({ ...owner, courseIds: [] }, tutor)).toBe(false);
  });

  it("el administrador y la consulta de plataforma alcanzan a todos", () => {
    expect(inReviewScope({ ...owner, courseIds: [] }, admin)).toBe(true);
    expect(inReviewScope(owner, { ...admin, membershipId: null })).toBe(true);
  });

  it("nunca los propios ni los de un suspendido", () => {
    expect(inReviewScope(owner, { ...admin, membershipId: "titular" })).toBe(false);
    expect(inReviewScope({ ...owner, status: "suspended" }, admin)).toBe(false);
    expect(inReviewScope({ ...owner, status: "suspended" }, tutor)).toBe(false);
  });
});
