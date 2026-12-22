import type { Actor } from "./approval";

/** The three people a demo visitor can act as. All fictional. */
export const PEOPLE = [
  { id: "maya", name: "Maya Lindqvist", role: "clerk" },
  { id: "tom", name: "Tom Achterberg", role: "manager" },
  { id: "ines", name: "Ines Okafor", role: "controller" },
] as const satisfies readonly Actor[];

export type PersonId = (typeof PEOPLE)[number]["id"];
export const PERSON_IDS = PEOPLE.map(({ id }) => id) as [PersonId, ...PersonId[]];
export const DEFAULT_PERSON: PersonId = "tom";

export function findPerson(id: string): Actor | null {
  return PEOPLE.find((person) => person.id === id) ?? null;
}
