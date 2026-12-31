export interface Household {
  id: string;
  name: string;
}

export interface Member {
  id: string;
  householdId: string;
  email: string;
}
