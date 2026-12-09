import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, OnChanges } from '@angular/core';

import { SafeIntegerUtil } from '../../../../shared/utils/safe-integer.util';

import {
  TournamentGroupRandomAllocationPreviewResponse,
  TournamentGroupResponse,
  TournamentGroupTeamResponse
} from '../../../../core/models/tournament-group.model';

@Component({
  selector: 'app-random-allocation-preview',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './random-allocation-preview.html',
  styleUrl: './random-allocation-preview.scss'
})
export class RandomAllocationPreview implements OnChanges {

  // ==========================================
  // 1. COMPONENT INPUTS AND OUTPUTS
  // ==========================================

  @Input() preview: TournamentGroupRandomAllocationPreviewResponse | null = null;
  @Input() isLoading = false;
  @Input() isSubmitting = false;
  @Input() submissionBlocked = false;
  @Input() confirmationEnabled = false;
  @Input() errorMessage = '';
  @Input() existingAllocatedTeams = 0;

  @Output() regeneratePreview = new EventEmitter<void>();
  @Output() confirmAllocation = new EventEmitter<void>();
  @Output() cancelPreview = new EventEmitter<void>();

  // ==========================================
  // 2. PREVIEW STATE
  // ==========================================

  get isBusy(): boolean {
    return this.isLoading || this.isSubmitting;
  }

  orderedGroups: TournamentGroupResponse[] = [];
  warnings: string[] = [];
  errors: string[] = [];
  previewValid = false;
  minimumGroupSize = 0;
  maximumGroupSize = 0;
  groupSizeDifference = 0;
  totalLeagueMatches = 0;
  allocationProgress = 0;
  private orderedTeams = new Map<string, TournamentGroupTeamResponse[]>();

  get hasExistingAllocations(): boolean {
    return this.existingAllocatedTeams > 0;
  }

  // ==========================================
  // 3. GROUP AND LEAGUE MATCH STATISTICS
  // ==========================================
  ngOnChanges(): void {
    const p = this.preview;
    this.warnings = Array.isArray(p?.warnings) ? p.warnings.filter(v => typeof v === 'string') : [];
    this.errors = Array.isArray(p?.errors) ? p.errors.filter(v => typeof v === 'string') : [];
    this.previewValid = this.validatePreview();
    this.orderedGroups = [];
    this.orderedTeams.clear();
    this.minimumGroupSize = this.maximumGroupSize = this.groupSizeDifference = 0;
    this.totalLeagueMatches = this.allocationProgress = 0;
    if (!p || !this.previewValid) return;
    this.orderedGroups = [...p.groups].sort((a, b) => a.displayOrder - b.displayOrder);
    this.minimumGroupSize = this.maximumGroupSize = this.orderedGroups[0].teams.length;
    for (const group of this.orderedGroups) {
      this.orderedTeams.set(group.id, [...group.teams].sort((a, b) => a.displayOrder - b.displayOrder));
      this.minimumGroupSize = Math.min(this.minimumGroupSize, group.teams.length);
      this.maximumGroupSize = Math.max(this.maximumGroupSize, group.teams.length);
      this.totalLeagueMatches += this.getGroupLeagueMatches(group);
    }
    this.groupSizeDifference = this.maximumGroupSize - this.minimumGroupSize;
    this.allocationProgress = 100;
  }

  getOrderedTeams(group: TournamentGroupResponse): TournamentGroupTeamResponse[] {
    return this.orderedTeams.get(group.id) ?? [];
  }

  getGroupLeagueMatches(group: TournamentGroupResponse): number {
    const count = group.teams.length;
    return count * (count - 1) / 2;
  }

  // ==========================================
  // 4. PREVIEW CONSISTENCY CHECKS
  // ==========================================
  private validatePreview(): boolean {
    const p = this.preview;
    if (!p || p.previewSuccessful !== true || p.balancedGroupSizes !== true ||
        typeof p.configurationId !== 'string' || !p.configurationId.trim() ||
        !Array.isArray(p.errors) || p.errors.length !== 0 ||
        !Array.isArray(p.warnings) || !p.warnings.every(v => typeof v === 'string') ||
        !SafeIntegerUtil.isValidRandomSeed(p.randomSeed) ||
        !SafeIntegerUtil.isValidVersion(p.expectedVersion) ||
        !SafeIntegerUtil.isValidVersion(p.totalGroups) || p.totalGroups < 2 ||
        !Array.isArray(p.groups) || p.groups.length !== p.totalGroups ||
        !SafeIntegerUtil.isValidVersion(p.totalEligibleTeams) ||
        p.totalUnallocatedTeams !== 0 || p.totalAllocatedTeams !== p.totalEligibleTeams) return false;

    const groupIds = new Set<string>();
    const groupOrders = new Set<number>();
    const teamIds = new Set<string>();
    let min = Infinity, max = 0;
    for (const group of p.groups) {
      if (!group || typeof group.id !== 'string' || !group.id.trim() || groupIds.has(group.id) ||
          typeof group.name !== 'string' || !group.name.trim() ||
          group.configurationId !== p.configurationId ||
          !Number.isSafeInteger(group.displayOrder) || group.displayOrder < 1 || groupOrders.has(group.displayOrder) ||
          !Array.isArray(group.teams) || group.teams.length !== group.totalTeams || group.totalTeams < 2) return false;
      groupIds.add(group.id);
      groupOrders.add(group.displayOrder);
      min = Math.min(min, group.teams.length);
      max = Math.max(max, group.teams.length);
      const orders = new Set<number>();
      for (const team of group.teams) {
        if (!team || typeof team.tournamentTeamId !== 'string' || !team.tournamentTeamId.trim() ||
            teamIds.has(team.tournamentTeamId) || typeof team.teamName !== 'string' ||
            team.groupId !== group.id || team.configurationId !== p.configurationId ||
            team.status !== 'ACTIVE' || !Number.isInteger(team.displayOrder) ||
            team.displayOrder < 1 || team.displayOrder > group.teams.length || orders.has(team.displayOrder)) return false;
        teamIds.add(team.tournamentTeamId);
        orders.add(team.displayOrder);
      }
    }
    return teamIds.size === p.totalEligibleTeams && max - min <= 1;
  }

  // ==========================================
  // 5. ACTION AVAILABILITY
  // ==========================================

  get canRegenerate(): boolean {
    return !this.isBusy && !this.submissionBlocked;
  }

  get canConfirm(): boolean {
    return this.confirmationEnabled && !this.isBusy &&
      !this.submissionBlocked && !this.errorMessage && this.previewValid;
  }

  get canCancel(): boolean {
    return !this.isBusy;
  }

  // ==========================================
  // 6. USER ACTIONS
  // ==========================================

  regenerate(): void {
    if (this.canRegenerate) this.regeneratePreview.emit();
  }

  confirm(): void {
    if (this.canConfirm) this.confirmAllocation.emit();
  }

  cancel(): void {
    if (this.canCancel) this.cancelPreview.emit();
  }
}
