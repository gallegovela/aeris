-- El estado de publicación pasa de la versión vigente al caso.
UPDATE "clinical_case" AS c SET "published" = v."published"
FROM "clinical_case_version" AS v WHERE v."id" = c."current_version_id";
