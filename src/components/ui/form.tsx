import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "./button";

export function FieldLabel({
  children,
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("mb-1.5 block text-xs font-medium text-[var(--text-secondary)]", className)}
      {...props}
    >
      {children}
    </label>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  prefixText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, prefixText, ...props }, ref) => {
    if (prefixText) {
      return (
        <div className="relative flex min-w-0 items-center">
          <span className="pointer-events-none absolute left-3 text-xs font-medium text-[var(--text-secondary)]">
            {prefixText}
          </span>
          <input
            ref={ref}
            className={cn(
              "h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-7 pr-3 text-sm text-[var(--text-primary)] transition-[border-color,box-shadow] placeholder:text-[var(--text-secondary)]/60 focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50",
              className
            )}
            {...props}
          />
        </div>
      );
    }

    return (
      <input
        ref={ref}
        className={cn(
          "h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] transition-[border-color,box-shadow] placeholder:text-[var(--text-secondary)]/60 focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => {
  return (
    <div className="relative min-w-0">
      <select
        ref={ref}
        className={cn(
          "h-10 w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-3 pr-9 text-sm text-[var(--text-primary)] transition-[border-color,box-shadow] focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
        aria-hidden="true"
      />
    </div>
  );
});
Select.displayName = "Select";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)] transition-[border-color,box-shadow] placeholder:text-[var(--text-secondary)]/60 focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-accent)] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";
