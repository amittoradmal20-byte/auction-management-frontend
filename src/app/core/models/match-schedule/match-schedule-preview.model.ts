import { DayOfWeek, MatchStage } from './match-schedule.model';
import { MatchScheduleCreateRequest } from './match-schedule-create-request.model';

export type MatchSchedulePreviewStatus =
  | 'SUCCESS'
  | 'INSUFFICIENT_CAPACITY'
  | 'SIMULATION_FAILED'
  | 'VALIDATION_FAILED';

// ==========================================
// 1. SCHEDULE CAPACITY RESPONSE
// ==========================================

export interface ScheduleCapacityResponse {
  totalTeams: number;
  qualifyingTeamCount: number;
  totalLeagueMatches: number;
  totalPlayoffMatches: number;
  totalRequiredMatches: number;
  leagueMatchesPerTeam: number;
  totalCalendarDays: number;
  availablePlayingDays: number;
  numberOfGrounds: number;
  dailyPlayingMinutes: number;
  matchDurationMinutes: number;
  breakBetweenMatchesMinutes: number;
  slotsPerGroundPerDay: number;
  slotsPerDay: number;
  totalAvailableSlots: number;
  spareSlots: number;
  additionalSlotsRequired: number;
  requiredCapacityUtilizationPercentage: number;
  sufficientCapacity: boolean;
}

// ==========================================
// 2. SCHEDULE DAY ANALYSIS RESPONSE
// ==========================================

export interface ScheduleDayAnalysisResponse {
  dayNumber: number;
  matchDate: string | null;
  dayOfWeek: DayOfWeek;
  leagueMatches: number;
  playoffMatches: number;
  totalMatches: number;
  availableSlots: number;
  allocatedSlots: number;
  unusedSlots: number;
  capacityUtilizationPercentage: number;
  participatingLeagueTeams: number;
  nonParticipatingLeagueTeams: number;
  firstMatchStartTime: string | null;
  lastMatchEndTime: string | null;
  availableGrounds: number;
  utilizedGrounds: number;
  groundWiseMatchCount: Record<string, number>;
  hasScheduledMatches: boolean;
  fullyUtilized: boolean;
}

// ==========================================
// 3. SCHEDULE TEAM ANALYSIS RESPONSE
// ==========================================

export interface ScheduleTeamAnalysisResponse {
  tournamentTeamId: string | null;
  teamId: string | null;
  teamName: string | null;
  teamShortName: string | null;
  randomNumber: number;
  requiredLeagueMatches: number;
  allocatedLeagueMatches: number;
  remainingLeagueMatches: number;
  availablePlayingDays: number;
  actualPlayingDays: number;
  daysWithoutMatches: number;
  dailyMatchCount: Record<string, number>;
  minimumMatchesPerDay: number;
  maximumMatchesPerDay: number;
  averageMatchesPerDay: number;
  dailyMatchDifference: number;
  requiredMinimumRestMinutes: number;
  actualMinimumRestMinutes: number | null;
  actualMaximumRestMinutes: number | null;
  averageRestMinutes: number | null;
  requiredMinimumMatchesBetweenAppearances: number;
  actualMinimumMatchesBetweenAppearances: number | null;
  firstMatchStartTime: string | null;
  lastMatchEndTime: string | null;
  configuredMaxMatchesPerTeamPerDay: number;
  dailyMatchLimitSatisfied: boolean;
  minimumRestSatisfied: boolean;
  appearanceGapSatisfied: boolean;
  allLeagueMatchesAllocated: boolean;
}

// ==========================================
// 4. SCHEDULE PREVIEW TEAM DRAW RESPONSE
// ==========================================

export interface SchedulePreviewTeamDrawResponse {
  tournamentTeamId: string | null;
  teamId: string | null;
  teamName: string | null;
  teamShortName: string | null;
  teamLogoUrl: string | null;
  randomNumber: number;
}

// ==========================================
// 5. SCHEDULE PREVIEW FIXTURE RESPONSE
// ==========================================

export interface SchedulePreviewFixtureResponse {
  matchNumber: number;
  roundNumber: number;
  matchStage: MatchStage;
  homeTournamentTeamId: string | null;
  homeTeamId: string | null;
  homeTeamName: string | null;
  homeTeamShortName: string | null;
  homeTeamLogoUrl: string | null;
  awayTournamentTeamId: string | null;
  awayTeamId: string | null;
  awayTeamName: string | null;
  awayTeamShortName: string | null;
  awayTeamLogoUrl: string | null;
  homeTeamSource: string | null;
  awayTeamSource: string | null;
  dayNumber: number;
  matchDate: string | null;
  startTime: string | null;
  endTime: string | null;
  groundNumber: number;
}

// ==========================================
// 6. SCHEDULE ANALYSIS RESPONSE
// ==========================================

export interface ScheduleAnalysisResponse {
  capacity: ScheduleCapacityResponse;
  dayAnalysis: ScheduleDayAnalysisResponse[];
  totalUtilizedPlayingDays: number;
  unusedPlayingDays: number;
  minimumMatchesPerDay: number;
  maximumMatchesPerDay: number;
  averageMatchesPerDay: number;
  dailyMatchDifference: number;
  busiestDayNumber: number | null;
  leastBusyDayNumber: number | null;
  teamAnalysis: ScheduleTeamAnalysisResponse[];
  teamsPlayingOnAllAvailableDays: number;
  teamsWithDaysWithoutMatches: number;
  maximumTeamDailyMatchDifference: number;
  averageTeamDailyMatchDifference: number;
  allocatedLeagueMatches: number;
  allocatedPlayoffMatches: number;
  totalAllocatedMatches: number;
  unallocatedMatches: number;
  allocationSuccessful: boolean;
  validationPerformed: boolean;
  equalLeagueMatchDistribution: boolean;
  dailyMatchLimitSatisfied: boolean;
  minimumRestSatisfied: boolean;
  appearanceGapSatisfied: boolean;
  noTeamOverlaps: boolean;
  noGroundOverlaps: boolean;
  allMandatoryConstraintsSatisfied: boolean;
  playoffsEnabled: boolean;
  playoffAllocationSuccessful: boolean;
  playoffDependenciesSatisfied: boolean;
  leagueCompletionTime: string | null;
  firstPlayoffStartTime: string | null;
  finalMatchCompletionTime: string | null;
  leagueToPlayoffRestMinutes: number | null;
  leagueToPlayoffRestSatisfied: boolean | null;
  dayBalanceScore: number | null;
  teamBalanceScore: number | null;
  overallBalanceScore: number | null;
  balanceRating: string | null;
  strengths: string[];
  observations: string[];
  warnings: string[];
  errors: string[];
}

// ==========================================
// 7. SCHEDULE RECOMMENDATION RESPONSE
// ==========================================

export interface ScheduleRecommendationResponse {
  recommendationCode: string | null;
  category: string | null;
  severity: string | null;
  priority: number;
  title: string | null;
  description: string | null;
  reason: string | null;
  expectedBenefit: string | null;
  currentValues: Record<string, unknown>;
  recommendedValues: Record<string, unknown>;
  recommendedConfiguration: MatchScheduleCreateRequest | null;
  simulationPerformed: boolean;
  simulationSuccessful: boolean | null;
  simulationMessage: string | null;
  currentCapacity: ScheduleCapacityResponse | null;
  recommendedCapacity: ScheduleCapacityResponse | null;
  currentDayAnalysis: ScheduleDayAnalysisResponse[];
  recommendedDayAnalysis: ScheduleDayAnalysisResponse[];
  currentTeamAnalysis: ScheduleTeamAnalysisResponse[];
  recommendedTeamAnalysis: ScheduleTeamAnalysisResponse[];
  currentBalanceScore: number | null;
  recommendedBalanceScore: number | null;
  improvementPercentage: number | null;
  improvementVerified: boolean;
  applicable: boolean;
  requiresOrganizerApproval: boolean;
  benefits: string[];
  warnings: string[];
}

// ==========================================
// 8. MATCH SCHEDULE PREVIEW RESPONSE
// ==========================================

export interface MatchSchedulePreviewResponse {
  tournamentId: string | null;
  tournamentName: string | null;
  tournamentLogoUrl: string | null;
  scheduleName: string | null;
  previewSuccessful: boolean;
  simulationPerformed: boolean;
  configurationValid: boolean;
  readyToCreate: boolean;
  previewStatus: MatchSchedulePreviewStatus;
  message: string | null;
  configuration: MatchScheduleCreateRequest | null;
  randomSeed: number | null;
  totalTeams: number;
  totalLeagueMatches: number;
  totalPlayoffMatches: number;
  totalMatches: number;
  totalAllocatedMatches: number;
  totalPlayingDays: number;
  teamDraws: SchedulePreviewTeamDrawResponse[];
  fixtures: SchedulePreviewFixtureResponse[];
  analysis: ScheduleAnalysisResponse | null;
  recommendations: ScheduleRecommendationResponse[];
  warnings: string[];
  errors: string[];
  previewGeneratedAt: string | null;
  processingTimeMillis: number;
}

