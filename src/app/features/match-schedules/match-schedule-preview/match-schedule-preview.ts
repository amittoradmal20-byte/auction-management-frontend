import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

import {
  MatchSchedulePreviewResponse,
  ScheduleCapacityResponse,
  ScheduleAnalysisResponse,
  ScheduleDayAnalysisResponse,
  ScheduleTeamAnalysisResponse,
  ScheduleRecommendationResponse
} from '../../../core/models/match-schedule/match-schedule-preview.model';

type ConstraintStatus = 'PASSED' | 'FAILED' | 'NOT_EVALUATED' | 'NOT_APPLICABLE';

interface ConstraintResult {
  label: string;
  status: ConstraintStatus;
}

@Component({
  selector: 'app-match-schedule-preview',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './match-schedule-preview.html',
  styleUrl: './match-schedule-preview.scss'
})
export class MatchSchedulePreview {

  // =====================================
  // 1. PREVIEW RESPONSE INPUT
  // =====================================

  @Input() previewResponse: MatchSchedulePreviewResponse | null = null;

  // =====================================
  // 2. CAPACITY ANALYSIS
  // =====================================

  get capacity(): ScheduleCapacityResponse | null {
    return this.previewResponse?.analysis?.capacity ?? null;
  }

  // =====================================
  // 3. CAPACITY SUFFICIENCY
  // =====================================

  get sufficientCapacity(): boolean {
    return this.capacity?.sufficientCapacity === true;
  }

  // =====================================
  // 4. REQUIRED CAPACITY UTILIZATION
  // =====================================

  get capacityUtilizationPercentage(): number {
    return this.capacity?.requiredCapacityUtilizationPercentage ?? 0;
  }

  // =====================================
  // 5. CAPACITY PROGRESS BAR WIDTH
  // =====================================

  get capacityProgressWidth(): number {
    const percentage = this.capacityUtilizationPercentage;

    return Number.isFinite(percentage)
      ? Math.min(100, Math.max(0, percentage))
      : 0;
  }

  // =====================================
  // 6. ADDITIONAL REQUIRED SLOTS
  // =====================================

  get additionalSlotsRequired(): number {
    return this.capacity?.additionalSlotsRequired ?? 0;
  }
  // =====================================
  // 7. SCHEDULE ANALYSIS
  // =====================================

  get analysis(): ScheduleAnalysisResponse | null {
    return this.previewResponse?.analysis ?? null;
  }

  get validationPerformed(): boolean {
    return this.analysis?.validationPerformed === true;
  }

  // =====================================
  // 8. BALANCE SCORES
  // =====================================

  get overallBalanceScore(): number | null {
    return this.normalizeScore(this.analysis?.overallBalanceScore);
  }

  get dayBalanceScore(): number | null {
    return this.normalizeScore(this.analysis?.dayBalanceScore);
  }

  get teamBalanceScore(): number | null {
    return this.normalizeScore(this.analysis?.teamBalanceScore);
  }

  get balanceRating(): string | null {
    return this.overallBalanceScore === null
      ? null : this.analysis?.balanceRating ?? null;
  }

  private normalizeScore(score: number | null | undefined): number | null {
    return this.validationPerformed && typeof score === 'number'
      && Number.isFinite(score) && score >= 0 && score <= 100
      ? score : null;
  }

  // =====================================
  // 9. SCORE PRESENTATION HELPERS
  // =====================================

  getScoreRating(score: number | null): string {
    if (score === null) return 'Not Evaluated';
    if (score >= 90) return 'Excellent';
    if (score >= 80) return 'Very Good';
    if (score >= 70) return 'Good';
    if (score >= 50) return 'Fair';
    return 'Poor';
  }

  getScoreClass(score: number | null): string {
    if (score === null) return 'score-neutral';
    if (score >= 90) return 'score-excellent';
    if (score >= 80) return 'score-very-good';
    if (score >= 70) return 'score-good';
    if (score >= 50) return 'score-fair';
    return 'score-poor';
  }

  getScoreProgress(score: number | null): number {
    return score ?? 0;
  }

  // =====================================
  // 10. MANDATORY CONSTRAINT VALIDATION
  // =====================================

  get mandatoryConstraintStatus(): ConstraintStatus {
    return this.resolveConstraintStatus(this.analysis?.allMandatoryConstraintsSatisfied);
  }

  get constraintResults(): ConstraintResult[] {
    const a = this.analysis;
    const playoffs = a?.playoffsEnabled === true;
    return [
      { label: 'Equal league match distribution', status: this.resolveConstraintStatus(a?.equalLeagueMatchDistribution) },
      { label: 'Daily match limit (league)', status: this.resolveConstraintStatus(a?.dailyMatchLimitSatisfied) },
      { label: 'Minimum rest (league)', status: this.resolveConstraintStatus(a?.minimumRestSatisfied) },
      { label: 'Appearance gap (league)', status: this.resolveConstraintStatus(a?.appearanceGapSatisfied) },
      { label: 'No team overlaps', status: this.resolveConstraintStatus(a?.noTeamOverlaps) },
      { label: 'No ground overlaps', status: this.resolveConstraintStatus(a?.noGroundOverlaps) },
      { label: 'Playoff allocation', status: this.resolveConstraintStatus(a?.playoffAllocationSuccessful, playoffs) },
      { label: 'Playoff dependencies', status: this.resolveConstraintStatus(a?.playoffDependenciesSatisfied, playoffs) },
      { label: 'League-to-playoff rest', status: this.resolveConstraintStatus(a?.leagueToPlayoffRestSatisfied, playoffs) }
    ];
  }

  private resolveConstraintStatus(
    value: boolean | null | undefined,
    applicable = true
  ): ConstraintStatus {
    if (!this.validationPerformed) return 'NOT_EVALUATED';
    if (!applicable) return 'NOT_APPLICABLE';
    if (value === true) return 'PASSED';
    if (value === false) return 'FAILED';
    return 'NOT_EVALUATED';
  }
  // =====================================
  // 11. DAY-WISE ANALYSIS
  // =====================================

  get dayAnalysis(): ScheduleDayAnalysisResponse[] {
    return this.analysis?.dayAnalysis ?? [];
  }

  get hasDayAnalysis(): boolean {
    return this.dayAnalysis.length > 0;
  }

  get busiestDay(): ScheduleDayAnalysisResponse | null {
    return this.dayAnalysis.find(day =>
      day.dayNumber === this.analysis?.busiestDayNumber) ?? null;
  }

  get leastBusyDay(): ScheduleDayAnalysisResponse | null {
    return this.dayAnalysis.find(day =>
      day.dayNumber === this.analysis?.leastBusyDayNumber) ?? null;
  }

  // =====================================
  // 12. DAILY DISTRIBUTION HELPERS
  // =====================================

  getDayCapacityProgress(day: ScheduleDayAnalysisResponse): number {
    return this.clampPercentage(day.capacityUtilizationPercentage);
  }

  getDayMatchProgress(matches: number, day: ScheduleDayAnalysisResponse): number {
    return day.availableSlots > 0
      ? this.clampPercentage(matches / day.availableSlots * 100)
      : 0;
  }

  getGroundMatchCounts(day: ScheduleDayAnalysisResponse):
    { groundNumber: number; matchCount: number }[] {
    return Object.entries(day.groundWiseMatchCount ?? {})
      .map(([ground, matchCount]) => ({ groundNumber: Number(ground), matchCount }))
      .sort((a, b) => a.groundNumber - b.groundNumber);
  }

  private clampPercentage(value: number): number {
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  }
  // =====================================
  // 13. TEAM-WISE ANALYSIS
  // =====================================

  get teamAnalysis(): ScheduleTeamAnalysisResponse[] {
    return this.analysis?.teamAnalysis ?? [];
  }

  get hasTeamAnalysis(): boolean {
    return this.teamAnalysis.length > 0;
  }

  // =====================================
  // 14. TEAM DAILY DISTRIBUTION HELPERS
  // =====================================

  get teamPlayingDates(): string[] {
    return [...new Set([
      ...this.dayAnalysis.map(day => day.matchDate).filter((date): date is string => date !== null),
      ...this.teamAnalysis.flatMap(team => Object.keys(team.dailyMatchCount ?? {}))
    ])].sort();
  }

  getTeamDailyMatchCount(team: ScheduleTeamAnalysisResponse, date: string): number | null {
    return team.dailyMatchCount?.[date] ?? null;
  }

  getTeamAllocationProgress(team: ScheduleTeamAnalysisResponse): number {
    return team.requiredLeagueMatches > 0
      ? this.clampPercentage(team.allocatedLeagueMatches / team.requiredLeagueMatches * 100)
      : 0;
  }

  getTeamDailyMatchProgress(team: ScheduleTeamAnalysisResponse, date: string): number {
    const count = this.getTeamDailyMatchCount(team, date);
    return count !== null && team.configuredMaxMatchesPerTeamPerDay > 0
      ? this.clampPercentage(count / team.configuredMaxMatchesPerTeamPerDay * 100)
      : 0;
  }

  // =====================================
  // 15. TEAM REST AND APPEARANCE HELPERS
  // =====================================

  formatRestMinutes(minutes: number | null | undefined): string {
    if (minutes == null || !Number.isFinite(minutes) || minutes < 0) return '—';
    const rounded = Math.round(minutes);
    const hours = Math.floor(rounded / 60);
    const remainder = rounded % 60;
    return hours > 0 ? `${hours}h ${remainder}m` : `${remainder}m`;
  }

  // =====================================
  // 16. TEAM CONSTRAINT VALIDATION
  // =====================================

  getTeamConstraintResults(team: ScheduleTeamAnalysisResponse): ConstraintResult[] {
    const hasMultipleMatches = team.allocatedLeagueMatches >= 2;
    return [
      { label: 'All league matches allocated', status: this.resolveConstraintStatus(team.allLeagueMatchesAllocated) },
      { label: 'Daily match limit', status: this.resolveConstraintStatus(team.dailyMatchLimitSatisfied) },
      { label: 'Minimum rest', status: this.resolveConstraintStatus(team.minimumRestSatisfied, hasMultipleMatches) },
      { label: 'Appearance gap', status: this.resolveConstraintStatus(team.appearanceGapSatisfied, hasMultipleMatches) }
    ];
  }

  // =====================================
  // 17. SMART RECOMMENDATION DATA
  // =====================================

  get recommendations(): ScheduleRecommendationResponse[] {
    return this.previewResponse?.recommendations ?? [];
  }

  get hasRecommendations(): boolean {
    return this.recommendations.length > 0;
  }

  // =====================================
  // 18. RECOMMENDATION SUMMARY
  // =====================================

  get totalRecommendations(): number {
    return this.recommendations.length;
  }

  get criticalRecommendationCount(): number {
    return this.recommendations.filter(r => r.severity === 'CRITICAL').length;
  }

  get verifiedRecommendationCount(): number {
    return this.recommendations.filter(r => this.isRecommendationVerified(r)).length;
  }

  get applicableRecommendationCount(): number {
    return this.recommendations.filter(r => this.canApplyRecommendation(r)).length;
  }

  // =====================================
  // 19. CATEGORY AND SEVERITY PRESENTATION
  // =====================================

  getRecommendationCategoryLabel(category: string | null): string {
    switch (category) {
      case 'CAPACITY': return 'Capacity';
      case 'DAY_BALANCE': return 'Day Balance';
      case 'TEAM_BALANCE': return 'Team Balance';
      default: return category ? this.formatRecommendationKey(category) : 'Unspecified';
    }
  }

  getRecommendationSeverityClass(severity: string | null): string {
    switch (severity) {
      case 'CRITICAL': return 'text-bg-danger';
      case 'HIGH': return 'text-bg-warning';
      case 'MEDIUM': return 'text-bg-info';
      case 'LOW': return 'text-bg-secondary';
      default: return 'text-bg-light';
    }
  }

  getRecommendationIcon(category: string | null): string {
    switch (category) {
      case 'CAPACITY': return 'bi-speedometer2';
      case 'DAY_BALANCE': return 'bi-calendar3';
      case 'TEAM_BALANCE': return 'bi-people';
      default: return 'bi-lightbulb';
    }
  }

  // =====================================
  // 20. CONFIGURATION COMPARISON
  // =====================================

  getRecommendationConfigurationChanges(recommendation: ScheduleRecommendationResponse):
    { key: string; label: string; currentValue: unknown; recommendedValue: unknown }[] {
    const current = this.previewResponse?.configuration;
    const recommended = recommendation.recommendedConfiguration;
    if (!current || !recommended) return [];

    const keys = Object.keys(recommended) as (keyof typeof recommended)[];
    const normalize = (value: unknown): unknown =>
      Array.isArray(value) ? [...value].sort() : value;

    return keys
      .filter(key => key !== 'randomSeed' && key !== 'tournamentId' && key !== 'name')
      .filter(key => JSON.stringify(normalize(current[key])) !==
        JSON.stringify(normalize(recommended[key])))
      .map(key => ({
        key,
        label: this.formatRecommendationKey(key),
        currentValue: current[key],
        recommendedValue: recommended[key]
      }));
  }

  formatRecommendationKey(key: string): string {
    const label = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/_/g, ' ').toLowerCase();
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  formatRecommendationValue(value: unknown): string {
    if (value == null) return '—';
    if (Array.isArray(value)) return value.length
      ? value.map(item => this.formatRecommendationValue(item)).join(', ') : 'None';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';
    if (typeof value === 'string') return value || '—';
    return JSON.stringify(value) ?? '—';
  }

  // =====================================
  // 21. CAPACITY AND BALANCE IMPROVEMENT
  // =====================================

  getRecommendationSlotDifference(recommendation: ScheduleRecommendationResponse): number | null {
    const before = recommendation.currentCapacity?.totalAvailableSlots;
    const after = recommendation.recommendedCapacity?.totalAvailableSlots;
    return typeof before === 'number' && typeof after === 'number'
      && Number.isFinite(before) && Number.isFinite(after) ? after - before : null;
  }

  getRecommendationBalanceDifference(recommendation: ScheduleRecommendationResponse): number | null {
    const before = recommendation.currentBalanceScore;
    const after = recommendation.recommendedBalanceScore;
    return typeof before === 'number' && typeof after === 'number'
      && Number.isFinite(before) && Number.isFinite(after)
      && before >= 0 && before <= 100 && after >= 0 && after <= 100
      ? Math.round((after - before) * 100) / 100 : null;
  }

  getRecommendationImprovement(recommendation: ScheduleRecommendationResponse): number | null {
    const value = recommendation.improvementPercentage;
    return this.isRecommendationVerified(recommendation) && typeof value === 'number'
      && Number.isFinite(value) ? value : null;
  }

  // =====================================
  // 22. SIMULATION AND VERIFICATION STATUS
  // =====================================

  getRecommendationSimulationStatus(recommendation: ScheduleRecommendationResponse): string {
    if (!recommendation.simulationPerformed) return 'Not Simulated';
    if (recommendation.simulationSuccessful === true) return 'Successful';
    if (recommendation.simulationSuccessful === false) return 'Failed';
    return 'Not Evaluated';
  }

  isRecommendationVerified(recommendation: ScheduleRecommendationResponse): boolean {
    return recommendation.simulationPerformed === true
      && recommendation.simulationSuccessful === true
      && recommendation.improvementVerified === true;
  }

  canApplyRecommendation(recommendation: ScheduleRecommendationResponse): boolean {
    return this.isRecommendationVerified(recommendation)
      && recommendation.applicable === true
      && recommendation.recommendedConfiguration != null;
  }
}
