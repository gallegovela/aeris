import { describe, expect, it } from "vitest";
import { acceptInvitationSchema, type MeResponse } from "./auth.schema.js";
import { inviteSchema } from "./courses.schema.js";
import { pendingProfileStep, profileUpdateSchema } from "./person.schema.js";

const me = (options: {
  names?: boolean;
  invited?: boolean;
  memberships?: ("active" | "suspended")[];
}): MeResponse => ({
  account: {
    email: "persona@fixture.example",
    firstName: options.names ? "Nombre" : null,
    lastName: options.names ? "Ficticio" : null,
  },
  membership: null,
  hospital: null,
  memberships: (options.memberships ?? []).map((status) => ({
    hospitalId: "h",
    hospitalName: "Hospital",
    isAdmin: false,
    status,
  })),
  invitations: options.invited
    ? [{ hospitalId: "i", hospitalName: "Otro", isAdmin: true, alias: null, courses: [] }]
    : [],
  platformRoles: [],
  platformHospitals: [],
});

// Cubre: CA-PER-11
describe("paso pendiente", () => {
  it("con nombre y apellidos no queda ninguno", () => {
    expect(pendingProfileStep(me({ names: true, invited: true }))).toBeNull();
  });

  it("sin nombres y con invitación, sin membresías activas, hay que aceptar", () => {
    expect(pendingProfileStep(me({ invited: true }))).toBe("accept");
    expect(pendingProfileStep(me({ invited: true, memberships: ["suspended"] }))).toBe("accept");
  });

  it("en otro caso, hay que completar los datos", () => {
    expect(pendingProfileStep(me({ memberships: ["active"] }))).toBe("complete");
    expect(pendingProfileStep(me({ memberships: ["suspended"] }))).toBe("complete");
    expect(pendingProfileStep(me({ invited: true, memberships: ["active"] }))).toBe("complete");
    expect(pendingProfileStep(me({}))).toBe("complete");
  });
});

// Cubre: CA-PER-10, CA-CUR-03
describe("contratos de persona", () => {
  const names = { firstName: "  Nombre ", lastName: "Ficticio" };

  it("recorta los textos y cuenta caracteres, no unidades UTF-16", () => {
    expect(profileUpdateSchema.parse(names)).toEqual({
      firstName: "Nombre",
      lastName: "Ficticio",
    });
    expect(profileUpdateSchema.safeParse({ ...names, alias: "😀😀" }).success).toBe(true);
    for (const wrong of [
      { alias: "a" },
      { alias: "x".repeat(31) },
      { firstName: "  " },
      { lastName: "x".repeat(81) },
      { email: "otro@fixture.example" },
    ]) {
      expect(profileUpdateSchema.safeParse({ ...names, ...wrong }).success).toBe(false);
    }
  });

  it("aceptar no admite fecha de incorporación y un tutor no lleva fecha", () => {
    const accept = {
      hospitalId: "0199c0de-0000-7000-8000-000000000000",
      alias: "Alias",
      ...names,
    };
    expect(acceptInvitationSchema.safeParse(accept).success).toBe(true);
    expect(acceptInvitationSchema.safeParse({ ...accept, joinDate: "2026-01-01" }).success).toBe(
      false,
    );
    const invite = { email: "persona@fixture.example", alias: "Alias", joinDate: "2026-01-01" };
    expect(inviteSchema.safeParse({ ...invite, role: "resident" }).success).toBe(true);
    expect(inviteSchema.safeParse({ ...invite, role: "tutor" }).success).toBe(false);
  });
});
