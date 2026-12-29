// Datos ficticios del seed de pruebas (design.md §Seed de pruebas).

/** `uuid` fijo con formato v7: grupo (tipo de dato) y número. */
export const fixtureId = (group: number, n: number) =>
  `00000000-0000-7000-8${String(group).padStart(3, "0")}-${String(n).padStart(12, "0")}`;

export const FIXTURE_GROUPS = {
  module: 1,
  link: 2,
  question: 3,
  questionVersion: 4,
  case: 5,
  caseVersion: 6,
} as const;

export const HOSPITALS = [
  { slug: "valme", name: "Hospital Universitario de Valme" },
  { slug: "prueba", name: "Hospital de Prueba" },
] as const;

export const ADMINS = {
  valme: ["admin1@valme.example", "admin2@valme.example"],
  prueba: ["admin@prueba.example"],
} as const;

export const PLATFORM_EMAIL = "plataforma@aeris.example";

export interface FixtureMember {
  hospital: "valme" | "prueba";
  email: string;
  role: "tutor" | "resident";
  alias: string;
  /** Posiciones en el itinerario por defecto (1 = R1). */
  courses: number[];
}

export const MEMBERS: readonly FixtureMember[] = [
  {
    hospital: "valme",
    email: "tutor@valme.example",
    role: "tutor",
    alias: "tutor",
    courses: [1, 2],
  },
  ...[1, 2, 3, 4, 5].map(
    (course): FixtureMember => ({
      hospital: "valme",
      email: `residente${course}@valme.example`,
      role: "resident",
      alias: `Residente ${course}`,
      courses: [course],
    }),
  ),
  {
    hospital: "valme",
    email: "multi@aeris.example",
    role: "resident",
    alias: "Multi Valme",
    courses: [1],
  },
  {
    hospital: "prueba",
    email: "multi@aeris.example",
    role: "resident",
    alias: "Multi Prueba",
    courses: [1],
  },
];

export const TOPICS = ["Apendicitis", "Colecistitis", "Obstrucción intestinal", "Diverticulitis"];

const MODULE_LIST: readonly { name: string; courses: number[] }[] = [
  { name: "Urgencias básico", courses: [1] },
  { name: "Urgencias avanzado", courses: [2, 3, 4, 5] },
  { name: "ATLS y trauma", courses: [4, 5] },
  { name: "Hepatobiliopancreática", courses: [3, 4, 5] },
  { name: "Cirugía colorrectal", courses: [3, 4, 5] },
  { name: "Tracto digestivo superior", courses: [3, 4, 5] },
  { name: "Cirugía endocrina", courses: [2, 3, 4, 5] },
];

export const MODULES = MODULE_LIST.map((module, index) => {
  const first = index === 0;
  return {
    id: fixtureId(FIXTURE_GROUPS.module, index + 1),
    name: module.name,
    courses: module.courses,
    cover: (index % 6) + 1,
    syllabus: first ? TOPICS.join("\n") : "",
    published: first,
    mandatory: first,
    simulationsAllowed: first,
    pilotNotice: first,
  };
});

export const PILOT_MODULE_ID = fixtureId(FIXTURE_GROUPS.module, 1);

export const BIBLIOGRAPHY = [
  "WSES 2020 · Apendicitis aguda",
  "WSES 2020 · Diverticulitis aguda",
  "WSES 2020 · Obstrucción intestinal",
  "Guías de Bolonia 2017 · Colecistitis aguda",
].map((title, index) => ({
  id: fixtureId(FIXTURE_GROUPS.link, index + 1),
  position: index + 1,
  title,
  url: `https://example.org/bibliografia/${index + 1}`,
}));

/** 12 preguntas ficticias, 3 por tema. */
export const QUESTIONS = TOPICS.flatMap((topic, topicIndex) =>
  [1, 2, 3].map((n) => {
    const position = topicIndex * 3 + n;
    return {
      id: fixtureId(FIXTURE_GROUPS.question, position),
      versionId: fixtureId(FIXTURE_GROUPS.questionVersion, position),
      position,
      topic,
      stem: `Pregunta ficticia ${n} sobre ${topic.toLowerCase()}`,
      options: ["Opción ficticia 1", "Opción ficticia 2", "Opción ficticia 3", "Opción ficticia 4"],
      correct: "A",
      explanation: "Comentario ficticio para pruebas.",
    };
  }),
);

export const CASES = [
  "Dolor en hipocondrio derecho",
  "Dolor en fosa ilíaca izquierda",
].map((title, index) => ({
  id: fixtureId(FIXTURE_GROUPS.case, index + 1),
  versionId: fixtureId(FIXTURE_GROUPS.caseVersion, index + 1),
  title,
  body: "Caso clínico inventado para pruebas; no corresponde a ningún paciente.",
  options: ["Decisión ficticia 1", "Decisión ficticia 2", "Decisión ficticia 3"],
  referenceOption: "A",
  explanation: "Comentario ficticio para pruebas.",
}));
