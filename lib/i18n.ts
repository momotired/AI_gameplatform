import { cookies } from "next/headers";
import { dictionaries, LOCALE_COOKIE, normalizeLocale, type Locale } from "@/lib/i18n-shared";

export { dictionaries, LOCALE_COOKIE, normalizeLocale, type Dictionary, type Locale } from "@/lib/i18n-shared";

export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  return normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);
}

export async function getDictionary() {
  return dictionaries[await getLocale()];
}
