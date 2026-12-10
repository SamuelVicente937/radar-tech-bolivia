import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

const CONTROL =
  'h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-60 dark:border-night-line dark:bg-night-raised dark:text-slate-100';

interface FieldProps {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}

/** A labelled form control; the label wraps the control so no id wiring is needed. */
export function Field({ label, hint, className, children }: FieldProps) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1 text-sm', className)}>
      <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

export interface Option {
  value: string;
  label: string;
}

interface SelectProps {
  value: string | undefined;
  options: Option[];
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string | undefined) => void;
}

export function Select({ value, options, placeholder, disabled, onChange }: SelectProps) {
  return (
    <select
      className={CONTROL}
      value={value ?? ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value || undefined)}
    >
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

interface DateInputProps {
  value: string | undefined;
  min?: string;
  max?: string;
  onChange: (value: string | undefined) => void;
}

export function DateInput({ value, min, max, onChange }: DateInputProps) {
  return (
    <input
      type="date"
      className={CONTROL}
      value={value ?? ''}
      min={min}
      max={max}
      onChange={(event) => onChange(event.target.value || undefined)}
    />
  );
}

interface TextInputProps {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}

export function TextInput({ value, placeholder, onChange }: TextInputProps) {
  return (
    <input
      type="search"
      className={CONTROL}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
