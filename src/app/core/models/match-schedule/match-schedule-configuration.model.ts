// Match Schedule configuration API models.
// UUID and LocalDateTime values are transported as JSON strings.
// Java Long values use JSON numbers; versions and seeds must be safe integers.

// ==========================================
// 1. COMPETITION AND QUALIFICATION TYPES
// ==========================================

export type CompetitionFormat =
  | 'STANDARD_LEAGUE'
  | 'GROUP_BASED_LEAGUE';

export type QualificationMethod = 'FIXED_PER_GROUP';

// ==========================================
// 2. KNOCKOUT MAPPING TYPES
// ==========================================

export type KnockoutMappingMethod = 'MANUAL' | 'RANDOM';

export type KnockoutMappingTiming = 'BEFORE_LEAGUE' | 'AFTER_LEAGUE';

export type KnockoutMappingStatus = 'PENDING' | 'DRAFT' | 'LOCKED';

export type KnockoutParticipantSide = 'HOME' | 'AWAY';

// ==========================================
// 3. KNOCKOUT REST STAGE TYPE
// ==========================================

export type KnockoutRestStage =
  | 'ROUND_OF_32'
  | 'ROUND_OF_16'
  | 'QUARTERFINAL'
  | 'SEMIFINAL'
  | 'QUALIFIER_1'
  | 'ELIMINATOR'
  | 'QUALIFIER_2'
  | 'FINAL';

// ==========================================
// 4. KNOCKOUT CONFIGURATION REQUEST
// ==========================================

export interface MatchScheduleKnockoutConfigRequest {
  mappingMethod: KnockoutMappingMethod;
  mappingTiming: KnockoutMappingTiming;
  avoidSameGroupInFirstRound: boolean;
}

// ==========================================
// 5. STAGE REST CONFIGURATION REQUEST
// ==========================================

export interface MatchScheduleStageRestConfigRequest {
  matchStage: KnockoutRestStage;
  minimumRestMinutes: number;
}

// ==========================================
// 6. KNOCKOUT CONFIGURATION RESPONSE
// ==========================================

export interface MatchScheduleKnockoutConfigResponse {
  id: string;
  mappingMethod: KnockoutMappingMethod;
  mappingTiming: KnockoutMappingTiming;
  mappingStatus: KnockoutMappingStatus;
  avoidSameGroupInFirstRound: boolean;
  randomSeed: number | null;
  version: number;
  confirmedBy: string | null;
  confirmedAt: string | null;
}

// ==========================================
// 7. STAGE REST CONFIGURATION RESPONSE
// ==========================================

export interface MatchScheduleStageRestConfigResponse {
  id: string;
  matchStage: KnockoutRestStage;
  minimumRestMinutes: number;
}
