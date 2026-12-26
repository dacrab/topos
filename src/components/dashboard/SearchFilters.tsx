"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

type FilterConfig = {
  name: string;
  type: "text" | "select" | "number";
  placeholder?: string;
  options?: { value: string; label: string }[];
};

export function SearchFilters({ filters }: { filters: FilterConfig[] }) {
  const t = useTranslations("Common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filterNames = filters.map((f) => f.name).join("\n");
  const queryString = searchParams.toString();
  const [values, setValues] = useState<Record<string, string>>(() => {
    const params = new URLSearchParams(queryString);
    return Object.fromEntries(filters.map((f) => [f.name, params.get(f.name) ?? ""]));
  });
  const valuesRef = useRef(values);
  valuesRef.current = values;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(queryString);
    const names = filterNames ? filterNames.split("\n") : [];
    setValues(Object.fromEntries(names.map((name) => [name, params.get(name) ?? ""])));
  }, [queryString, filterNames]);

  function pushValues(next: Record<string, string>) {
    const params = new URLSearchParams(window.location.search);
    for (const name of Object.keys(next)) {
      const value = next[name];
      if (value) params.set(name, value);
      else params.delete(name);
    }
    params.delete("page");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function handleChange(name: string, value: string, debounce: boolean) {
    const next = { ...valuesRef.current, [name]: value };
    valuesRef.current = next;
    setValues(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (debounce) {
      timerRef.current = setTimeout(() => pushValues(valuesRef.current), 300);
    } else {
      pushValues(next);
    }
  }

  function clearFilters() {
    if (timerRef.current) clearTimeout(timerRef.current);
    valuesRef.current = {};
    setValues({});
    router.push(pathname);
  }

  const hasFilters = filters.some((f) => values[f.name]);

  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-border bg-card/40 px-2 py-2">
      {filters.map((f) => {
        const current = values[f.name] ?? "";
        if (f.type === "select" && f.options) {
          return (
            <Select
              key={f.name}
              value={current}
              onChange={(e) => handleChange(f.name, e.target.value, false)}
              className="h-9 w-auto min-w-[140px] py-1.5"
            >
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          );
        }
        return (
          <div key={f.name} className="relative min-w-[150px] flex-1 sm:max-w-[220px]">
            {f.type === "text" && (
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            )}
            <Input
              type={f.type === "number" ? "number" : "text"}
              placeholder={f.placeholder}
              value={current}
              onChange={(e) => handleChange(f.name, e.target.value, f.type === "text")}
              className={f.type === "text" ? "h-9 py-1.5 pl-9" : "h-9 py-1.5"}
            />
          </div>
        );
      })}

      {hasFilters && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto text-muted-foreground"
          onClick={clearFilters}
        >
          <X className="h-3.5 w-3.5" />
          {t("clearFilters")}
        </Button>
      )}
    </div>
  );
}
