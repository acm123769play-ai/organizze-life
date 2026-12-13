import { forwardRef, useEffect, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { centsToInput, parseMoney } from '@/lib/money';
import { PALETTE } from '@/lib/constants';

const control =
  'w-full rounded-xl border bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 disabled:bg-slate-50 disabled:text-slate-500 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 dark:disabled:bg-slate-800/60';

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
  className,
}: {
  label?: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      {children}
      {error ? <p className="text-xs text-negative">{error}</p> : hint ? <p className="text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  hint?: string;
  wrapperClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, className, wrapperClassName, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={inputId} className={wrapperClassName}>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={!!error}
        className={clsx(control, 'h-10', error ? 'border-negative' : 'border-slate-200', className)}
        {...rest}
      />
    </Field>
  );
});

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string | null;
  hint?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  wrapperClassName?: string;
}

export function Select({ label, error, hint, options, placeholder, className, wrapperClassName, id, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={selectId} className={wrapperClassName}>
      <select
        id={selectId}
        aria-invalid={!!error}
        className={clsx(control, 'h-10 pr-8', error ? 'border-negative' : 'border-slate-200', className)}
        {...rest}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string | null;
  wrapperClassName?: string;
}

export function Textarea({ label, error, className, wrapperClassName, id, rows = 3, ...rest }: TextareaProps) {
  const autoId = useId();
  const tId = id ?? autoId;
  return (
    <Field label={label} error={error} htmlFor={tId} className={wrapperClassName}>
      <textarea
        id={tId}
        rows={rows}
        className={clsx(control, 'py-2 resize-y', error ? 'border-negative' : 'border-slate-200', className)}
        {...rest}
      />
    </Field>
  );
}

/**
 * Money input. Holds a text value while typing and reports cents (or null if invalid/empty).
 */
export function MoneyInput({
  label,
  value,
  onChange,
  error,
  hint,
  placeholder = '0,00',
  autoFocus,
  wrapperClassName,
}: {
  label?: string;
  value: number | null;
  onChange: (cents: number | null) => void;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  autoFocus?: boolean;
  wrapperClassName?: string;
}) {
  const [text, setText] = useState(() => (value === null ? '' : centsToInput(value).replace('.', ',')));
  useEffect(() => {
    // sync when value changes from outside (e.g. form reset)
    const parsed = parseMoney(text);
    if (parsed !== value) setText(value === null ? '' : centsToInput(value).replace('.', ','));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Input
      label={label}
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      error={error}
      hint={hint}
      autoFocus={autoFocus}
      wrapperClassName={wrapperClassName}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.trim() === '' ? null : parseMoney(e.target.value));
      }}
    />
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
  size = 'md',
  tone = 'brand',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: ReactNode;
  className?: string;
  size?: 'sm' | 'md';
  tone?: 'brand' | 'positive';
}) {
  return (
    <label className={clsx('inline-flex items-center gap-2 cursor-pointer select-none', className)}>
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onChange(!checked);
        }}
        className={clsx(
          'flex shrink-0 items-center justify-center rounded-md border transition-colors focus-ring',
          size === 'sm' ? 'h-4 w-4' : 'h-5 w-5',
          checked
            ? tone === 'positive'
              ? 'bg-positive border-positive text-white'
              : 'bg-brand-900 border-brand-900 text-white'
            : 'bg-white border-slate-300 hover:border-slate-400',
        )}
      >
        {checked && <Check className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={3} />}
      </button>
      {label && <span className="text-sm text-slate-700">{label}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
      {label && <span className="text-sm text-slate-700">{label}</span>}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx('relative h-6 w-11 shrink-0 rounded-full transition-colors focus-ring', checked ? 'bg-brand-900' : 'bg-slate-300')}
      >
        <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  );
}

export function ColorPicker({ value, onChange, label }: { value: string; onChange: (c: string) => void; label?: string }) {
  return (
    <Field label={label}>
      <div className="flex flex-wrap gap-2">
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Color ${c}`}
            onClick={() => onChange(c)}
            className={clsx('h-7 w-7 rounded-full border-2 transition-transform focus-ring', value === c ? 'border-slate-800 scale-110' : 'border-white shadow')}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </Field>
  );
}
