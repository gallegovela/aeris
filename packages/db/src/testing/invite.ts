// Invitación desde la línea de comandos, solo para pruebas:
// `tsx packages/db/src/testing/invite.ts <slug> <correo> <concesión>…`
// con concesión `admin`, `resident:R2` o `tutor:R1` (itinerario por defecto) y,
// opcionales, `alias=<texto>` y `join=<aaaa-mm-dd>`.
import { fileURLToPath } from "node:url";
import {
  DEFAULT_ITINERARY,
  type EnrollmentRole,
  madridToday,
  validateGrant,
} from "@aeris/shared";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { readDbEnv, runCli } from "../cli/env.js";
import { createDb, createPool } from "../client.js";
import { findCourses } from "../courses.js";
import { ensureAccount } from "../hospitals.js";
import { uuidv7 } from "../id.js";
import { hospital, invitation } from "../schema/core.js";
import { invitationCourse } from "../schema/courses.js";

const GRANT = /^(resident|tutor):(.+)$/;

export async function createInvitation(
  db: NodePgDatabase,
  slug: string,
  email: string,
  grants: readonly string[],
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Las invitaciones de prueba no se crean en producción");
  }
  await db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: hospital.id })
      .from(hospital)
      .where(eq(hospital.slug, slug));
    if (!target) throw new Error("No existe ese hospital");

    const all = await findCourses(tx, target.id);
    const option = (name: string) =>
      grants.find((grant) => grant.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;
    const grantedOn = madridToday(new Date());
    const courses = grants
      .filter((grant) => grant !== "admin" && !grant.includes("="))
      .map((grant) => {
        const [, role, name] = GRANT.exec(grant) ?? [];
        const course = all.find(
          (c) => c.itineraryName === DEFAULT_ITINERARY.name && c.name === name,
        );
        if (!course) throw new Error("Concesión no válida");
        return {
          itineraryId: course.itineraryId,
          courseId: course.id,
          role: role as EnrollmentRole,
          grantedOn,
        };
      });
    const isAdmin = grants.includes("admin");
    if (!validateGrant({ admin: isAdmin, courses })) throw new Error("Concesión no válida");

    const id = uuidv7();
    await ensureAccount(tx, email);
    await tx.insert(invitation).values({
      id,
      hospitalId: target.id,
      email: email.toLowerCase(),
      isAdmin,
      alias: option("alias"),
      joinDate: option("join"),
    });
    if (courses.length > 0) {
      await tx
        .insert(invitationCourse)
        .values(courses.map((c) => ({ ...c, hospitalId: target.id, invitationId: id })));
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runCli(async () => {
    const [slug, email, ...grants] = process.argv.slice(2);
    if (!slug || !email) throw new Error("Uso: invite.ts <slug> <correo> <concesión>…");
    const { databaseUrl, schema } = readDbEnv(process.env);
    const pool = createPool(databaseUrl, schema);
    try {
      await createInvitation(createDb(pool), slug, email, grants);
      // `runCli` antepone «OK: ».
      return "invitación creada";
    } finally {
      await pool.end();
    }
  });
}
