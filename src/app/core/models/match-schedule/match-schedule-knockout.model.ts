
import type {
  KnockoutMappingMethod,
  KnockoutMappingStatus,
  KnockoutParticipantSide,
  MatchScheduleKnockoutConfigResponse
} from './match-schedule-configuration.model';

import type {
  MatchStage
} from './match-schedule.model';

import type {
  ParticipantSourceType
} from './match-schedule-generation.model';

// Knockout Mapping API models.
// UUID values are transported as JSON strings.
// Java Long values use JSON numbers.
// Versions and random seeds must be safe integers.

// ==========================================
// 1. KNOCKOUT MAPPING SLOT REQUEST
// ==========================================

export interface KnockoutMappingSlotRequest {

  groupId: string;

  qualificationRank: number;

  bracketMatchNumber: number;

  participantSide: KnockoutParticipantSide;

}

// ==========================================
// 2. MANUAL KNOCKOUT MAPPING REQUEST
// ==========================================

export interface KnockoutManualMappingRequest {

  expectedVersion: number;

  mappings: KnockoutMappingSlotRequest[];

}

// ==========================================
// 3. RANDOM KNOCKOUT PREVIEW REQUEST
// ==========================================

export interface KnockoutRandomPreviewRequest {

  expectedVersion: number;

  randomSeed?: number | null;

}

// ==========================================
// 4. RANDOM KNOCKOUT CONFIRM REQUEST
// ==========================================

export interface KnockoutRandomConfirmRequest {

  expectedVersion: number;

  randomSeed: number;

  mappings: KnockoutMappingSlotRequest[];

}

// ==========================================
// 5. FINAL KNOCKOUT MAPPING CONFIRM REQUEST
// ==========================================

export interface KnockoutMappingConfirmRequest {

  expectedVersion: number;

}

// ==========================================
// 6. QUALIFICATION SLOT RESPONSE
// ==========================================

export interface QualificationSlotResponse {

  groupId: string;

  groupName: string;

  qualificationRank: number;

}

// ==========================================
// 7. KNOCKOUT QUALIFICATION RESPONSE
// ==========================================

export interface KnockoutQualificationResponse {

  matchScheduleId: string;

  groupConfigurationId: string;

  groupConfigurationVersion: number;

  version: number;

  qualifiersPerGroup: number;

  totalQualifiers: number;

  qualificationSlots: QualificationSlotResponse[];

}

// ==========================================
// 8. KNOCKOUT MAPPING SLOT RESPONSE
// ==========================================

export interface KnockoutMappingSlotResponse {

  bracketMatchNumber: number;

  participantSide: KnockoutParticipantSide;

  qualificationSlot: QualificationSlotResponse;

}

// ==========================================
// 9. KNOCKOUT MAPPING RESPONSE
// ==========================================

export interface KnockoutMappingResponse {

  matchScheduleId: string;

  configuration: MatchScheduleKnockoutConfigResponse;

  mappingMethod: KnockoutMappingMethod;

  randomSeed: number | null;

  preview: boolean;

  totalQualifiers: number;

  mappings: KnockoutMappingSlotResponse[];

}

// ==========================================
// 10. KNOCKOUT PARTICIPANT SOURCE RESPONSE
// ==========================================

export interface KnockoutParticipantSourceResponse {

  sourceType: ParticipantSourceType;

  qualificationSlot: QualificationSlotResponse | null;

  sourceMatchNumber: number | null;

}

// ==========================================
// 11. DYNAMIC KNOCKOUT MATCH RESPONSE
// ==========================================

export interface DynamicKnockoutMatchResponse {

  bracketMatchNumber: number;

  roundNumber: number;

  matchStage: MatchStage;

  homeSource: KnockoutParticipantSourceResponse | null;

  awaySource: KnockoutParticipantSourceResponse | null;

}

// ==========================================
// 12. DYNAMIC KNOCKOUT BRACKET RESPONSE
// ==========================================

export interface DynamicKnockoutBracketResponse {

  matchScheduleId: string;

  version: number;

  mappingStatus: KnockoutMappingStatus;

  totalQualifiers: number;

  totalRounds: number;

  totalMatches: number;

  matches: DynamicKnockoutMatchResponse[];

}
