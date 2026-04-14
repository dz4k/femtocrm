import { TZDate } from "@date-fns/tz"

export const defaultTZ = "Europe/Istanbul"

export const parseDatetimeLocal = (
  s: string,
) => new TZDate(s, defaultTZ).withTimeZone("GMT")
