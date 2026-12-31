import type { List } from "./food.ts";
import type { Household } from "./household.ts";

export interface PantryStore {
  load(): Promise<{ list: List; revision: number }>;
  // Atomically replace the list and increment the revision. Return false only on conflict.
  save(list: List, expectedRevision: number): Promise<boolean>;
}

export interface HouseholdStore {
  // Return null only when the verified email has no membership.
  findByEmail(email: string): Promise<Household | null>;
}
