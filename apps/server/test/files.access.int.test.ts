// Quién lee cada fichero.
import {
  enrollment,
  ensureAccount,
  file,
  insertHospitalWithAdmins,
  membership,
  uuidv7,
} from "@aeris/db";
import type { Actor, EnrollmentRole } from "@aeris/shared";
import { describe, expect, it } from "vitest";
import { assertUsableFile } from "../src/files/files.service.js";
import type { ImageReadPolicies } from "../src/files/read-policies.js";
import { memberActor } from "./support/actors.js";
import { pdfFile, pngImage } from "./support/files.js";
import { filesApp } from "./support/files-app.js";
import { type Fixture, withFixture } from "./support/fixtures.js";

/** Miembro nuevo del hospital de la fixture, inscrito en ese curso. */
async function addMember(f: Fixture, name: string, role: EnrollmentRole, courseId: string) {
  const id = uuidv7();
  const accountId = await f.db.transaction((tx) => ensureAccount(tx, `${name}@fixture.example`));
  await f.db
    .insert(membership)
    .values({ id, hospitalId: f.hospitalId, accountId, alias: name, status: "active" });
  const enrolled = f.actors.tutor.membership?.enrollments[0];
  if (!enrolled) throw new Error("El tutor no tiene curso");
  const course = { itineraryId: enrolled.itineraryId, courseId };
  await f.db
    .insert(enrollment)
    .values({ ...course, id: uuidv7(), hospitalId: f.hospitalId, membershipId: id, role });
  return memberActor({
    role,
    hospitalId: f.hospitalId,
    membershipId: id,
    accountId,
    enrollments: [{ ...course, role }],
  });
}

/** Administrador y residente de un segundo hospital. */
async function otherHospital(f: Fixture): Promise<Record<string, Actor>> {
  const { hospitalId, membershipIds } = await f.db.transaction((tx) =>
    insertHospitalWithAdmins(tx, {
      name: "Otro hospital ficticio",
      slug: "otro",
      adminEmails: ["admin1@otro.example", "admin2@otro.example"],
    }),
  );
  return {
    foreignAdmin: memberActor({ role: "admin", hospitalId, membershipId: membershipIds[0] }),
    foreignResident: memberActor({ role: "resident", hospitalId, membershipId: membershipIds[1] }),
  };
}

async function uploaded(promise: Promise<{ status: number; body: { id?: string } }>) {
  const { status, body } = await promise;
  expect(status).toBe(201);
  return body.id ?? "";
}

async function statuses(api: ReturnType<typeof filesApp>, id: string, who: string[]) {
  const result: Record<string, number> = {};
  for (const name of who) result[name] = (await api.read(name, id)).status;
  return result;
}

describe("lectura de ficheros", () => {
  // Cubre: CA-FIL-04
  it("justificante: titular, administrador, tutor de su curso y plataforma", async () => {
    await withFixture(async (f) => {
      const otherTutor = await addMember(f, "tutor-r2", "tutor", f.otherCourseId);
      const api = filesApp(f, { actors: { otherTutor } });
      const pdf = pdfFile();
      const id = await uploaded(api.uploadProof("owner", pdf));

      expect(
        await statuses(api, id, [
          "owner",
          "admin",
          "tutor",
          "platformView",
          "resident2",
          "otherTutor",
        ]),
      ).toEqual({
        owner: 200,
        admin: 200,
        tutor: 200,
        platformView: 200,
        resident2: 404,
        otherTutor: 404,
      });
      const response = await api.read("owner", id);
      expect(Buffer.from(await response.arrayBuffer()).equals(pdf)).toBe(true);
      expect(Object.fromEntries(response.headers)).toMatchObject({
        "content-type": "application/pdf",
        "content-length": String(pdf.length),
        "content-disposition": "inline",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      });
    });
  });

  // Cubre: RF-FIL-10 (contrato para quien enlaza un justificante)
  it("justificante: solo su titular lo puede enlazar", async () => {
    await withFixture(async (f) => {
      const id = await uploaded(filesApp(f).uploadProof("owner", pdfFile()));
      const base = { hospitalId: f.hospitalId, fileId: id, purpose: "achievement_proof" } as const;

      await expect(
        assertUsableFile(f.db, { ...base, ownerMembershipId: f.ownerMembershipId }),
      ).resolves.toBeUndefined();
      await expect(
        assertUsableFile(f.db, { ...base, ownerMembershipId: f.otherResidentMembershipId }),
      ).rejects.toMatchObject({ code: "NotFound" });
      // @ts-expect-error En un justificante el titular es obligatorio.
      await expect(assertUsableFile(f.db, base)).rejects.toMatchObject({ code: "NotFound" });
      await expect(
        assertUsableFile(f.db, {
          hospitalId: f.hospitalId,
          fileId: id,
          purpose: "question_image",
        }),
      ).rejects.toMatchObject({ code: "NotFound" });
      await expect(
        assertUsableFile(f.db, {
          hospitalId: f.hospitalId,
          fileId: f.imageFileId,
          purpose: "question_image",
        }),
      ).resolves.toBeUndefined();
    });
  });

  // Cubre: CA-FIL-07
  it("de otro hospital no existe", async () => {
    await withFixture(async (f) => {
      const api = filesApp(f, { actors: await otherHospital(f) });
      const proof = await uploaded(api.uploadProof("owner", pdfFile()));

      for (const id of [proof, f.imageFileId]) {
        expect(await statuses(api, id, ["foreignAdmin", "foreignResident"])).toEqual({
          foreignAdmin: 404,
          foreignResident: 404,
        });
      }
      await expect(
        assertUsableFile(f.db, {
          hospitalId: uuidv7(),
          fileId: f.imageFileId,
          purpose: "question_image",
        }),
      ).rejects.toMatchObject({ code: "NotFound" });
    });
  });

  // Cubre: CA-FIL-09
  it("imagen cerrada por defecto para el residente", async () => {
    await withFixture(async (f) => {
      const api = filesApp(f);
      for (const purpose of ["question_image", "case_image"]) {
        const id = await uploaded(api.uploadImage("tutor", await pngImage(), purpose));

        expect(await statuses(api, id, ["resident2", "owner", "admin", "tutor"])).toEqual({
          resident2: 404,
          owner: 404,
          admin: 200,
          tutor: 200,
        });
      }
    });
  });

  // Cubre: CA-FIL-10
  it("la consulta de plataforma lee y no sube", async () => {
    await withFixture(async (f) => {
      const api = filesApp(f);
      const proof = await uploaded(api.uploadProof("owner", pdfFile()));
      const before = [(await f.db.select().from(file)).length, f.storage.keys().length];

      expect((await api.uploadImage("platformView", await pngImage())).status).toBe(403);
      expect((await api.uploadProof("platformView", pdfFile())).status).toBe(403);
      expect([(await f.db.select().from(file)).length, f.storage.keys().length]).toEqual(before);
      for (const id of [proof, f.imageFileId]) {
        expect((await api.read("platformView", id)).status).toBe(200);
      }
    });
  });

  // Cubre: CA-FIL-12
  it("una política autoriza solo la imagen concreta", async () => {
    await withFixture(async (f) => {
      const asked: string[] = [];
      let allowed = "";
      const policies: ImageReadPolicies = {
        question_image: async ({ hospitalId, fileId }) => {
          asked.push(fileId);
          return hospitalId === f.hospitalId && fileId === allowed;
        },
      };
      const api = filesApp(f, { policies, actors: await otherHospital(f) });
      const png = await pngImage();
      allowed = await uploaded(api.uploadImage("tutor", png));
      const other = await uploaded(api.uploadImage("tutor", png));
      const caseImage = await uploaded(api.uploadImage("tutor", png, "case_image"));
      const proof = await uploaded(api.uploadProof("owner", pdfFile()));

      expect((await api.read("resident2", allowed)).status).toBe(200);
      expect((await api.read("resident2", other)).status).toBe(404);
      expect((await api.read("resident2", caseImage)).status).toBe(404);
      expect((await api.read("foreignResident", allowed)).status).toBe(404);
      expect((await api.read("resident2", proof)).status).toBe(404);
      expect(asked).toEqual([allowed, other]);
    });
  });
});
