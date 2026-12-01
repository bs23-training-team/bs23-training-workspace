/**
 * TEMPORARY. Replace with real endpoints when the identity/directory and assignment backend land.
 *
 * The people a PM can assign a course to. There is no backend for the directory yet, so this is a
 * fixed list. The id "dev-user" is the id the local auth bypass signs in, so the dev user can be
 * assigned a course and then see it.
 */

export type DevPerson = {
  id: string;
  name: string;
  code: string;
  email: string;
};

export const DEV_PEOPLE: DevPerson[] = [
  { id: "dev-user", name: "Dev User", code: "BS23001", email: "dev-user@local.test" },
  { id: "dev-user-2", name: "Rafi Ahmed", code: "BS23002", email: "dev-user-2@local.test" },
  { id: "dev-user-3", name: "Nusrat Jahan", code: "BS23003", email: "dev-user-3@local.test" },
  { id: "dev-user-4", name: "Tanvir Hasan", code: "BS23004", email: "dev-user-4@local.test" },
  { id: "dev-user-5", name: "Sadia Islam", code: "BS23005", email: "dev-user-5@local.test" },
];

/** The person with this id, if the list has one. */
export function devPersonById(id: string): DevPerson | null {
  return DEV_PEOPLE.find((p) => p.id === id) ?? null;
}
