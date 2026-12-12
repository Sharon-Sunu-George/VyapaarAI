import type { ReactNode } from "react";

interface PageHeaderProps {
  id?: string;
  title: string;
  description: string;
  action?: ReactNode;
}

export function PageHeader({
  id,
  title,
  description,
  action,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1
          id={id}
          className="text-2xl font-semibold tracking-tight text-foreground"
        >
          {title}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground text-pretty">
          {description}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
