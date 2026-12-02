/** One preference in a bordered group: its label and hint on the left, its control on the right. */
export function SettingsRow({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-16 items-center gap-6 px-5 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <label htmlFor={htmlFor} className="font-medium text-body">
          {label}
        </label>
        <p className="text-muted-foreground text-meta">{hint}</p>
      </div>
      {children}
    </div>
  );
}
