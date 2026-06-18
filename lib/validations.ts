export const genres = ["dodge", "collect", "shooter"] as const;
export const styles = ["pixel", "cartoon", "neon", "fantasy"] as const;

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function getStringField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
