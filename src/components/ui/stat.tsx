import type { LucideIcon } from "lucide-react";

type StatCardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
};

export function StatCard({ title, value, subtitle, icon: Icon }: StatCardProps) {
  return (
    <div className="group relative bg-background px-4 py-5 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <h3 className="meta-caps font-medium text-muted-foreground">{title}</h3>
          <div className="font-display text-[2rem] leading-none tracking-[-0.03em] text-foreground tabular-nums">
            {value}
          </div>
          {subtitle && <div className="pt-1 text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        {Icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-border text-accent transition-colors group-hover:border-foreground/40">
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </div>
  );
}
