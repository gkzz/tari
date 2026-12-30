import type { List } from "./food.ts";

export interface PantryStore {
  load(): Promise<{ list: List; revision: number }>;
  // Atomically replace the list and increment the revision. Return false only on conflict.
  save(list: List, expectedRevision: number): Promise<boolean>;
}
