export type ExtractFormat = "v1" | "v2";

export type MenuValidationResult =
  | { ok: true; jsonText: string }
  | { ok: false; error: string };

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseModelJson(raw: string): unknown {
  const cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("[");
    const end = cleaned.lastIndexOf("]");
    if (start === -1 || end === -1 || end <= start) {
      throw new Error("Response is not valid JSON and does not contain a JSON array.");
    }
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

function requiredString(value: unknown, path: string): string {
  if (typeof value !== "string") {
    throw new Error(`${path} must be a string.`);
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${path} cannot be empty.`);
  }

  return trimmed;
}

function nullableString(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new Error(`${path} must be a string or null.`);
  }

  const trimmed = value.trim();
  return trimmed || null;
}

function nullablePrice(value: unknown, path: string): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`${path} must be a finite number.`);
    return value;
  }
  if (typeof value === "string") {
    const numericText = value.replace(/[^0-9.,-]/g, "").replace(/,/g, "");
    const parsed = Number.parseFloat(numericText);
    if (Number.isFinite(parsed)) return parsed;
  }

  throw new Error(`${path} must be a number or null.`);
}

function validateV1(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error("Root value must be an array.");
  }

  return value.map((category, categoryIndex) => {
    const categoryPath = `[${categoryIndex}]`;
    if (!isRecord(category)) {
      throw new Error(`${categoryPath} must be an object.`);
    }
    if (!Array.isArray(category.entries)) {
      throw new Error(`${categoryPath}.entries must be an array.`);
    }

    return {
      title: requiredString(category.title, `${categoryPath}.title`),
      entries: category.entries.map((entry, entryIndex) => {
        const entryPath = `${categoryPath}.entries[${entryIndex}]`;
        if (!isRecord(entry)) {
          throw new Error(`${entryPath} must be an object.`);
        }

        return {
          title: requiredString(entry.title, `${entryPath}.title`),
          price: nullablePrice(entry.price, `${entryPath}.price`),
          description: nullableString(entry.description, `${entryPath}.description`),
        };
      }),
    };
  });
}

function validateV2(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error("Root value must be an array.");
  }

  return value.map((category, categoryIndex) => {
    const categoryPath = `[${categoryIndex}]`;
    if (!isRecord(category)) {
      throw new Error(`${categoryPath} must be an object.`);
    }
    if (!Array.isArray(category.menuItems)) {
      throw new Error(`${categoryPath}.menuItems must be an array.`);
    }

    return {
      uuid: null,
      key: null,
      name: requiredString(category.name, `${categoryPath}.name`),
      position: categoryIndex,
      menuItems: category.menuItems.map((item, itemIndex) => {
        const itemPath = `${categoryPath}.menuItems[${itemIndex}]`;
        if (!isRecord(item)) {
          throw new Error(`${itemPath} must be an object.`);
        }

        return {
          uuid: null,
          key: null,
          position: itemIndex,
          title: requiredString(item.title, `${itemPath}.title`),
          description: nullableString(item.description, `${itemPath}.description`),
          price: nullablePrice(item.price, `${itemPath}.price`),
        };
      }),
    };
  });
}

export function validateMenuJson(raw: string, format: ExtractFormat): MenuValidationResult {
  try {
    const parsed = parseModelJson(raw);
    const normalized = format === "v1" ? validateV1(parsed) : validateV2(parsed);
    return { ok: true, jsonText: JSON.stringify(normalized, null, 2) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Menu JSON failed schema validation.",
    };
  }
}
