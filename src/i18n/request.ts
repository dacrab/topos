import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { isOneOf } from "@/lib/utils";
import { routing } from "./routing";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const locale = cookieStore.get("NEXT_LOCALE")?.value ?? routing.defaultLocale;
  const validLocale = isOneOf(routing.locales, locale) ? locale : routing.defaultLocale;
  const messages = (await import(`../../messages/${validLocale}.json`)).default;
  return { locale: validLocale, messages };
});
