import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

import {
  MatchSchedulePreviewResponse,
  ScheduleCapacityResponse,
  ScheduleAnalysisResponse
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
}
