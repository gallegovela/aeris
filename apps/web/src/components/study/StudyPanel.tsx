// La pregunta en estudio con sus marcas y el paso a las vecinas. Sin peticiones.
import type { Letter, MarksInput, StudyQuestion } from "@aeris/shared";
import { useState } from "react";
import { fileUrl } from "../../lib/files";
import { QuestionView } from "../questions/QuestionView";
import { Button } from "../ui/button";

/** Guarda la opción elegida; se monta de nuevo con cada pregunta y versión. */
function StudyAnswer({
  question,
  onConfirm,
}: {
  question: StudyQuestion;
  onConfirm: (selected: Letter) => void;
}) {
  const [selected, setSelected] = useState<Letter | null>(null);
  const { answer } = question;
  return (
    <QuestionView
      topic={question.topic}
      stem={question.stem}
      options={question.options}
      imageSrc={question.imageFileId ? fileUrl(question.imageFileId) : question.imageUrl}
      selected={answer ? answer.selected : selected}
      onSelect={setSelected}
      onConfirm={() => {
        if (selected) onConfirm(selected);
      }}
      solution={answer}
    />
  );
}

export function StudyPanel({
  question,
  marks,
  savingMarks,
  notice,
  onMarks,
  onConfirm,
  onPrevious,
  onNext,
}: {
  question: StudyQuestion;
  marks: MarksInput;
  savingMarks: boolean;
  notice: string | null;
  onMarks: (marks: MarksInput) => void;
  onConfirm: (selected: Letter) => void;
  onPrevious: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const toggle = (key: keyof MarksInput, label: string) => (
    <Button
      type="button"
      size="sm"
      variant={marks[key] ? "default" : "outline"}
      aria-pressed={marks[key]}
      disabled={savingMarks}
      onClick={() => onMarks({ ...marks, [key]: !marks[key] })}
    >
      {label}
    </Button>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-ink">Pregunta {question.position}</h2>
        <div className="flex flex-wrap gap-2">
          {toggle("favorite", "Favorita")}
          {toggle("doubtful", "Dudosa")}
        </div>
      </div>
      {notice && (
        <p role="alert" className="text-danger">
          {notice}
        </p>
      )}
      <StudyAnswer
        key={`${question.questionId}:${question.versionId}`}
        question={question}
        onConfirm={onConfirm}
      />
      <div className="flex flex-wrap justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={onPrevious === null}
          onClick={() => onPrevious?.()}
        >
          Anterior
        </Button>
        <Button type="button" variant="outline" disabled={onNext === null} onClick={() => onNext?.()}>
          Siguiente
        </Button>
      </div>
    </div>
  );
}
