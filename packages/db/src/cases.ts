// Casos clínicos y sus versiones. Todo filtrado por `hospital_id`; los retirados y
// los de módulos retirados no existen. Aquí no se importa nada privado.
import type { CaseContent, Letter } from "@aeris/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Tx } from "./hospitals.js";
import { uuidv7 } from "./id.js";
import { clinicalCase, clinicalCaseVersion, studyModule } from "./schema/content.js";

type Db = NodePgDatabase | Tx;

/** Con el contenido de la versión actual. */
export type CaseRecord = CaseContent & {
  id: string;
  moduleId: string;
  versionId: string;
  version: number;
  published: boolean;
};

const current = (hospitalId: string) =>
  and(
    eq(clinicalCase.hospitalId, hospitalId),
    isNull(clinicalCase.retiredAt),
    isNull(studyModule.retiredAt),
  );

const ofModule = and(
  eq(studyModule.hospitalId, clinicalCase.hospitalId),
  eq(studyModule.id, clinicalCase.moduleId),
);

const currentVersion = and(
  eq(clinicalCaseVersion.hospitalId, clinicalCase.hospitalId),
  eq(clinicalCaseVersion.id, clinicalCase.currentVersionId),
);

async function selectCases(
  db: Db,
  hospitalId: string,
  filter: ReturnType<typeof eq>,
): Promise<CaseRecord[]> {
  const rows = await db
    .select({
      id: clinicalCase.id,
      moduleId: clinicalCase.moduleId,
      published: clinicalCase.published,
      versionId: clinicalCaseVersion.id,
      version: clinicalCaseVersion.version,
      title: clinicalCaseVersion.title,
      body: clinicalCaseVersion.body,
      options: clinicalCaseVersion.options,
      referenceOption: clinicalCaseVersion.referenceOption,
      explanation: clinicalCaseVersion.explanation,
      imageFileId: clinicalCaseVersion.imageFileId,
    })
    .from(clinicalCase)
    .innerJoin(studyModule, ofModule)
    .innerJoin(clinicalCaseVersion, currentVersion)
    .where(and(current(hospitalId), filter))
    .orderBy(asc(clinicalCase.createdAt), asc(clinicalCase.id));
  // La restricción de la tabla limita la referencia a las letras.
  return rows.map((row) => ({ ...row, referenceOption: row.referenceOption as Letter }));
}

export async function listCases(
  db: Db,
  hospitalId: string,
  moduleId: string,
): Promise<CaseRecord[]> {
  return selectCases(db, hospitalId, eq(clinicalCase.moduleId, moduleId));
}

export async function findCase(db: Db, hospitalId: string, id: string): Promise<CaseRecord | null> {
  const [row] = await selectCases(db, hospitalId, eq(clinicalCase.id, id));
  return row ?? null;
}

const versionValues = (content: CaseContent) => ({
  title: content.title,
  body: content.body,
  options: content.options,
  referenceOption: content.referenceOption,
  explanation: content.explanation,
  imageFileId: content.imageFileId,
});

/** El caso con su versión 1. */
export async function insertCase(
  tx: Tx,
  hospitalId: string,
  moduleId: string,
  item: CaseContent & { id: string; published: boolean },
): Promise<void> {
  // La versión actual se enlaza después: las dos claves ajenas se cruzan.
  await tx
    .insert(clinicalCase)
    .values({ id: item.id, hospitalId, moduleId, published: item.published });
  await appendCaseVersion(tx, hospitalId, item.id, { ...item, version: 1 });
}

/** Versión nueva y actual. */
export async function appendCaseVersion(
  tx: Tx,
  hospitalId: string,
  caseId: string,
  input: CaseContent & { version: number },
): Promise<void> {
  const id = uuidv7();
  await tx
    .insert(clinicalCaseVersion)
    .values({ ...versionValues(input), id, hospitalId, caseId, version: input.version });
  await tx
    .update(clinicalCase)
    .set({ currentVersionId: id })
    .where(and(eq(clinicalCase.hospitalId, hospitalId), eq(clinicalCase.id, caseId)));
}

export async function setCasePublished(
  tx: Tx,
  hospitalId: string,
  id: string,
  published: boolean,
): Promise<void> {
  await tx
    .update(clinicalCase)
    .set({ published })
    .where(and(eq(clinicalCase.hospitalId, hospitalId), eq(clinicalCase.id, id)));
}

/** Casos vigentes y publicados cuya versión ACTUAL usa ese fichero. */
export async function casesUsingImage(
  db: Db,
  hospitalId: string,
  fileId: string,
): Promise<{ moduleId: string }[]> {
  return db
    .select({ moduleId: clinicalCase.moduleId })
    .from(clinicalCase)
    .innerJoin(studyModule, ofModule)
    .innerJoin(clinicalCaseVersion, currentVersion)
    .where(
      and(
        current(hospitalId),
        eq(clinicalCase.published, true),
        eq(clinicalCaseVersion.imageFileId, fileId),
      ),
    );
}
