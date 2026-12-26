import type { LabelHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Input, Textarea } from "./input";

export function Label({
  className,
  htmlFor,
  children,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "font-mono text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-muted-foreground",
        className,
      )}
      htmlFor={htmlFor}
      {...props}
    >
      {children}
    </label>
  );
}

export function FormField({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Field({
  label,
  name,
  required,
  type = "text",
  ...props
}: {
  label: string;
  name: string;
  required?: boolean;
  type?: string;
  placeholder?: string;
  defaultValue?: string | number | undefined;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  rows?: number;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {type === "textarea" ? (
        <Textarea id={name} name={name} required={required} {...props} />
      ) : (
        <Input id={name} name={name} type={type} required={required} {...props} />
      )}
    </div>
  );
}

export function FormSubmitButton({
  isPending,
  pendingLabel,
  idleLabel,
}: {
  isPending: boolean;
  pendingLabel: string;
  idleLabel: string;
}) {
  return (
    <Button type="submit" variant="default" size="lg" disabled={isPending}>
      {isPending ? pendingLabel : idleLabel}
    </Button>
  );
}
