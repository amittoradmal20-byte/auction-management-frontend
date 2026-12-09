
// ==========================================
// 1. FIXTURE PREFERENCE TYPE
// ==========================================

export type FixturePreferenceType =
  | 'EXACT_MATCH_POSITION'
  | 'MATCH_POSITION_RANGE';


// ==========================================
// 2. FIXTURE PREFERENCE REQUEST
// ==========================================

export interface FixturePreferenceRequest {

  team1Id: string;

  team2Id: string;

  preferenceType: FixturePreferenceType;

  minimumPosition: number;

  maximumPosition?: number | null;

  mandatory: boolean;

}


// ==========================================
// 3. FIXTURE PREFERENCE RESPONSE
// ==========================================

export interface FixturePreferenceResponse {

  id: string;

  matchScheduleId: string;

  groupId: string;

  groupName: string;

  team1Id: string;

  team1Name: string;

  team1ShortName: string;

  team2Id: string;

  team2Name: string;

  team2ShortName: string;

  preferenceType: FixturePreferenceType;

  minimumPosition: number;

  maximumPosition: number;

  mandatory: boolean;

  createdAt: string;

  updatedAt: string;

}
