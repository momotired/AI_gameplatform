export type EditSpecV1 = {
  schemaVersion: "gameforge.editspec.v1";
  editableFields: Array<{
    key: string;
    label: string;
    type: "number" | "text" | "color" | "boolean" | "select" | "asset";
    defaultValue: unknown;
    min?: number;
    max?: number;
    options?: string[];
    description: string;
    affects: "visual" | "mechanic" | "difficulty" | "audio" | "metadata";
  }>;
  safeEditRules: {
    regenerateRequired: boolean;
    affectedFiles: string[];
  };
};

export const defaultEditableFieldKeys = [
  "playerSpeed",
  "enemySpeed",
  "spawnRate",
  "targetScore",
  "timeLimit",
  "backgroundColor",
  "difficulty",
  "playerName",
  "enemyName",
] as const;

export function validateEditSpec(value: unknown): { ok: true; value: EditSpecV1 } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, errors: ["EditSpec must be an object."] };
  }
  const spec = value as Partial<EditSpecV1>;
  if (spec.schemaVersion !== "gameforge.editspec.v1") errors.push("EditSpec schemaVersion must be gameforge.editspec.v1.");
  if (!Array.isArray(spec.editableFields) || spec.editableFields.length === 0) {
    errors.push("EditSpec editableFields are required.");
  } else {
    for (const field of spec.editableFields) {
      if (!field.key || !field.label || !field.type || !field.description || !field.affects) {
        errors.push(`EditSpec field is incomplete: ${field.key ?? "unknown"}.`);
      }
    }
  }
  if (!spec.safeEditRules || !Array.isArray(spec.safeEditRules.affectedFiles)) {
    errors.push("EditSpec safeEditRules are required.");
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: spec as EditSpecV1 };
}
