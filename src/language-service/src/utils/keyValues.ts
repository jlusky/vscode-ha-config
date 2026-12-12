import { isScalar, isSeq, parseAllDocuments, Scalar, visit } from "yaml";

/** A string value of one of the keys looked for, as written in the document */
export interface KeyValue {
  /** The key the value belongs to */
  key: string;
  /** The value, without quotes */
  value: string;
  /** Offsets of the value in the text, quotes included */
  start: number;
  end: number;
  /** The keys of the mappings around the value, outermost first, not including key */
  path: string[];
}

const BLOCK_SCALARS = new Set<string>([Scalar.BLOCK_FOLDED, Scalar.BLOCK_LITERAL]);

/**
 * Finds the values of the given keys by parsing the YAML, so only real keys count: not text
 * inside other values, templates, block scalars or comments. A value can be a scalar or a
 * list of scalars. Tagged values (!secret, !input, !include ...) and values that aren't
 * strings (null, numbers, booleans) are left out, as are block scalars.
 */
export function findKeyValues(text: string, keys: readonly string[]): KeyValue[] {
  const results: KeyValue[] = [];
  const wanted = new Set(keys);

  for (const document of parseAllDocuments(text, { uniqueKeys: false })) {
    // parseAllDocuments returns an empty list or a Composer error only for broken input;
    // a document with errors still has the parts that parsed
    if (!("contents" in document)) {
      continue;
    }
    visit(document, {
      Pair(_, pair, ancestors) {
        if (!isScalar(pair.key) || typeof pair.key.value !== "string") {
          return;
        }
        const key = pair.key.value;
        if (!wanted.has(key)) {
          return;
        }
        const path: string[] = [];
        for (const ancestor of ancestors) {
          if (
            ancestor !== null &&
            typeof ancestor === "object" &&
            "key" in ancestor &&
            isScalar(ancestor.key) &&
            typeof ancestor.key.value === "string"
          ) {
            path.push(ancestor.key.value);
          }
        }
        // A tagged list (!input, !!seq ...) is skipped as a whole, like a tagged value
        if (isSeq(pair.value) && pair.value.tag !== undefined) {
          return;
        }
        const items = isSeq(pair.value) ? pair.value.items : [pair.value];
        for (const item of items) {
          if (
            !isScalar(item) ||
            item.tag !== undefined ||
            typeof item.value !== "string" ||
            !item.range ||
            BLOCK_SCALARS.has(item.type ?? "")
          ) {
            continue;
          }
          results.push({
            key,
            value: item.value,
            start: item.range[0],
            end: item.range[1],
            path,
          });
        }
      },
    });
  }

  return results;
}
