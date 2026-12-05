import {
  DayOfWeek,
  SchedulingType,
  PlayoffFormat
} from './match-schedule.model';

import type {
  CompetitionFormat,
  QualificationMethod,
  MatchScheduleKnockoutConfigRequest,
  MatchScheduleStageRestConfigRequest
} from './match-schedule-configuration.model';

export interface MatchScheduleCreateRequest {

  // Tournament information
  tournamentId: string;
  name: string;

  // Scheduling configuration
  schedulingType: SchedulingType;
  leagueFormat: string;
  opponentsToSkip: number;
  playoffFormat: PlayoffFormat;
  qualifyingTeamCount: number;

  // Competition and group configuration
  competitionFormat?: CompetitionFormat;
  groupConfigurationId?: string | null;
  groupConfigurationVersion?: number | null;

  // Qualification configuration
  qualificationMethod?: QualificationMethod | null;
  qualifiersPerGroup?: number | null;

  // Knockout mapping configuration
  knockoutConfig?: MatchScheduleKnockoutConfigRequest | null;

  // Stage-specific rest configuration
  stageSpecificRestEnabled?: boolean;
  leagueToKnockoutGapMinutes?: number | null;
  stageRestConfigs?: MatchScheduleStageRestConfigRequest[];

  // Tournament dates
  startDate: string;
  endDate: string;

  allowedDaysOfWeek: DayOfWeek[];
  selectedDates: string[];
  excludedDates: string[];

  // Daily match timings
  dailyStartTime: string;
  dailyEndTime: string;

  matchDurationMinutes: number;
  breakBetweenMatchesMinutes: number;

  // Fairness configuration
  minimumRestMinutes: number;
  minimumMatchesBetweenAppearances: number;
  maxMatchesPerTeamPerDay: number;

  // Ground configuration
  numberOfGrounds: number;

  // Randomization
  randomSeed: number | null;
}
