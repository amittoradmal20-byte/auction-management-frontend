import type { MatchStage } from './match-schedule.model';

// ==========================================
// FIXTURE STATUS AND PARTICIPANT SOURCE TYPES
// ==========================================

export type MatchFixtureStatus =
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'POSTPONED'
  | 'CANCELLED'
  | 'ABANDONED';

export type ParticipantSourceType =
  | 'TOURNAMENT_TEAM'
  | 'GROUP_RANK'
  | 'MATCH_WINNER'
  | 'MATCH_LOSER'
  | 'OVERALL_RANK';

// ==========================================
// 1. MATCH SCHEDULE TEAM DRAW RESPONSE
// ==========================================

export interface MatchScheduleTeamDrawResponse {

  id: string;
  matchScheduleId: string;
  tournamentTeamId: string;
  teamId: string;
  teamName: string;
  teamShortName: string;
  randomNumber: number;

  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 2. MATCH SCHEDULE FIXTURE RESPONSE
// ==========================================

export interface MatchScheduleFixtureResponse {

  id: string;
  matchScheduleId: string;
  matchNumber: number;
  roundNumber: number;
  matchStage: MatchStage;
  status: MatchFixtureStatus;

  // Home team information
  homeTournamentTeamId: string | null;
  homeTeamName: string | null;
  homeTeamShortName: string | null;
  homeTeamLogoUrl: string | null;
  homeTeamSource: string | null;

  // Away team information
  awayTournamentTeamId: string | null;
  awayTeamName: string | null;
  awayTeamShortName: string | null;
  awayTeamLogoUrl: string | null;
  awayTeamSource: string | null;

  // Group and structured participant references
  tournamentGroupId: string | null;
  tournamentGroupName: string | null;
  homeSourceType: ParticipantSourceType | null;
  homeSourceGroupId: string | null;
  homeSourceGroupName: string | null;
  homeSourceRank: number | null;
  homeSourceMatchId: string | null;
  homeSourceMatchNumber: number | null;
  awaySourceType: ParticipantSourceType | null;
  awaySourceGroupId: string | null;
  awaySourceGroupName: string | null;
  awaySourceRank: number | null;
  awaySourceMatchId: string | null;
  awaySourceMatchNumber: number | null;

  // Match scheduling information
  matchDate: string | null;
  startTime: string | null;
  endTime: string | null;
  groundNumber: number | null;

  // Audit information
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 3. MATCH SCHEDULE GENERATION RESPONSE
// ==========================================

export interface MatchScheduleGenerationResponse {

  // Schedule information
  matchScheduleId: string;
  tournamentId: string;
  scheduleName: string;
  status: string;

  // Generation information
  generationNumber: number;
  randomSeed: number;
  regenerated: boolean;

  // Match statistics
  totalTeams: number;
  totalLeagueMatches: number;
  totalPlayoffMatches: number;
  totalMatches: number;

  // Generated team draws and fixtures
  teamDraws: MatchScheduleTeamDrawResponse[];
  fixtures: MatchScheduleFixtureResponse[];

  // Generation timestamp
  generatedAt: string;
}
