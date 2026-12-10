import { CV_TEXT_MAX_LENGTH } from '@radar/shared';
import { type FormEvent, useState } from 'react';
import { CV_INPUT, type CvInput } from '../../lib/api';
import { cn } from '../../lib/cn';
import { validateCvFile, validateCvText } from './cv-input';

type CvInputKind = CvInput['kind'];

const MODES: Array<{ kind: CvInputKind; label: string }> = [
  { kind: CV_INPUT.PDF, label: 'Subir PDF' },
  { kind: CV_INPUT.TEXT, label: 'Pegar texto' },
];

interface CvFormProps {
  isPending: boolean;
  onSubmit: (cv: CvInput) => void;
}

/** Takes the CV as a PDF or as pasted text and checks it before sending. */
export function CvForm({ isPending, onSubmit }: CvFormProps) {
  const [mode, setMode] = useState<CvInputKind>(CV_INPUT.PDF);
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === CV_INPUT.PDF) {
      const issue = file ? validateCvFile(file) : 'Elige el PDF de tu CV.';
      setProblem(issue);
      if (!issue && file) onSubmit({ kind: CV_INPUT.PDF, file });
      return;
    }
    const issue = validateCvText(text);
    setProblem(issue);
    if (!issue) onSubmit({ kind: CV_INPUT.TEXT, text });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4 rounded-lg bg-white p-4 ring-1 ring-slate-200 sm:p-6 dark:bg-night-raised dark:ring-night-line"
    >
      <div role="group" aria-label="Cómo enviar el CV" className="flex gap-1">
        {MODES.map((item) => (
          <button
            key={item.kind}
            type="button"
            aria-pressed={mode === item.kind}
            onClick={() => {
              setMode(item.kind);
              setProblem(null);
            }}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-ink dark:text-slate-300 dark:hover:text-white',
              mode === item.kind &&
                'bg-ink text-white hover:text-white dark:bg-white dark:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mode === CV_INPUT.PDF ? (
        <label className="block space-y-2">
          <span className="text-sm font-medium">
            PDF del CV (máximo 5 MB, con texto seleccionable)
          </span>
          <input
            type="file"
            accept="application/pdf"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-200 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink hover:file:bg-slate-300 dark:file:bg-night-line dark:file:text-slate-100"
          />
        </label>
      ) : (
        <label className="block space-y-2">
          <span className="text-sm font-medium">Texto del CV</span>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={10}
            maxLength={CV_TEXT_MAX_LENGTH}
            placeholder="Pega aquí tu experiencia, proyectos y conocimientos."
            className="block w-full rounded-md border border-slate-300 bg-transparent p-3 text-sm dark:border-night-line"
          />
        </label>
      )}

      {problem && (
        <p role="alert" className="text-sm font-medium text-aguayo-scarlet dark:text-red-300">
          {problem}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60 dark:bg-white dark:text-ink dark:hover:bg-slate-200"
        >
          {isPending ? 'Analizando…' : 'Analizar CV'}
        </button>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tu CV se analiza en memoria y no se guarda.
        </p>
      </div>
    </form>
  );
}
