import { isValidColor, isValidLength, readableForeground } from "./css-validation";
import type { TenantBranding } from "./validation";

export function tenantThemeCss(branding: TenantBranding | null | undefined): string {
  if (!branding) return "";

  const light = declarations({
    primary: branding.primary,
    accent: branding.accent ?? branding.primary,
    radius: branding.radius,
  });
  const dark = declarations({
    primary: branding.darkPrimary ?? branding.primary,
    accent: branding.darkAccent ?? branding.accent ?? branding.primary,
    radius: branding.radius,
  });

  const rules: string[] = [];
  if (light) rules.push(`.tenant-theme{${light}}`);
  if (dark) rules.push(`.dark .tenant-theme{${dark}}`);
  return rules.join("");
}

function token(value: unknown, valid: (v: unknown) => boolean): string | null {
  return valid(value) ? (value as string).trim() : null;
}

function declarations(input: {
  primary?: string | null | undefined;
  accent?: string | null | undefined;
  radius?: string | null | undefined;
}): string {
  const parts: string[] = [];

  const primary = token(input.primary, isValidColor);
  if (primary) {
    parts.push(
      `--primary:${primary}`,
      `--primary-foreground:${readableForeground(primary)}`,
      `--ring:${primary}`,
    );
  }

  const accent = token(input.accent, isValidColor);
  if (accent) parts.push(`--accent:${accent}`, `--accent-foreground:${readableForeground(accent)}`);

  const radius = token(input.radius, isValidLength);
  if (radius) parts.push(`--radius:${radius}`);

  return parts.join(";");
}
