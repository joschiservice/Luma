const canonicalUuid =
  "'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'";

/**
 * Builds SQL converting a trusted text expression to a uuid, NULL unless it is canonical text.
 * Compare a key column with this instead of casting the column to text, which keeps PostgreSQL
 * off the column's index. Malformed values match nothing instead of failing the statement.
 *
 * The result is a scalar subquery, so a correlated lookup compares the key with a plain parameter.
 * Under row-level security PostgreSQL does not use an inline conversion as an index condition
 * (from 17.12 even for a plain text column) and scans the table once per outer row.
 *
 * When the text reads a column from an earlier outer join, the subquery is not enough. Convert
 * first and join the plain value: `CROSS JOIN LATERAL (SELECT sqlUuid(...) AS id OFFSET 0) key
 * LEFT JOIN t ON t.id=key.id`, or a materialized CTE's column. Confirm with `EXPLAIN` as a
 * runtime role. Subqueries are not allowed in index expressions, constraints or defaults.
 */
export function sqlUuid(text: string): string {
  return `(SELECT ${castUuid(text)})`;
}

/**
 * Builds SQL converting a trusted `text[]` expression to a `uuid[]`, dropping malformed values,
 * for comparing a key column with `= ANY(...)`.
 */
export function sqlUuids(textArray: string): string {
  return `ARRAY(SELECT ${castUuid('value')} FROM unnest(${textArray}) value)`;
}

function castUuid(text: string): string {
  return `CASE WHEN ${text} ~ ${canonicalUuid} THEN (${text})::uuid END`;
}
