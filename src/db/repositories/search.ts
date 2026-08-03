import { getDb } from "../index";
import type { RelationRef } from "../types";

export interface SearchResult {
  entity_type: string;
  entity_id: number;
  title: string;
  snippet: string;
}

export const HIGHLIGHT_START = "\u0001";
export const HIGHLIGHT_END = "\u0002";

export async function getSearchResultsForRefs(
  refs: RelationRef[],
): Promise<SearchResult[]> {
  if (refs.length === 0) return [];
  const clauses = refs
    .map((_, index) => `(entity_type = $${index * 2 + 1} AND entity_id = $${index * 2 + 2})`)
    .join(" OR ");
  const values = refs.flatMap((ref) => [ref.entity_type, ref.entity_id]);
  const db = await getDb();
  return db.select<SearchResult[]>(
    `SELECT entity_type, entity_id, title, '' AS snippet
     FROM search_index
     WHERE ${clauses}`,
    values,
  );
}

export async function search(query: string): Promise<SearchResult[]> {
  if (!query.trim()) return [];
  const db = await getDb();
  // FTS5 MATCH query — escape special characters for safety
  const escapedQuery = query.replace(/["\\]/g, "").trim();
  if (!escapedQuery) return [];
  return db.select<SearchResult[]>(
    `SELECT entity_type, entity_id, title,
            snippet(search_index, 2, '${HIGHLIGHT_START}', '${HIGHLIGHT_END}', '…', 20) AS snippet
     FROM search_index
     WHERE search_index MATCH $1
     ORDER BY rank
     LIMIT 50`,
    [escapedQuery],
  );
}
