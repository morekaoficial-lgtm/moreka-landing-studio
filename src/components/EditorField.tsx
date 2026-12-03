import { useId, type ReactNode } from "react";

export function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  multiline = false,
  type = "text",
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  type?: "text" | "email" | "url" | "color";
  readOnly?: boolean;
}) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      {multiline ? (
        <textarea id={id} value={value} onChange={(event) => onChange?.(event.target.value)} placeholder={placeholder} readOnly={readOnly} rows={4} />
      ) : (
        <input id={id} type={type} value={value} onChange={(event) => onChange?.(event.target.value)} placeholder={placeholder} readOnly={readOnly} />
      )}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function PanelHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
