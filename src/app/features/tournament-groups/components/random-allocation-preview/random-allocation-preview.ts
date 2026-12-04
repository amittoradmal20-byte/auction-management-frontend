import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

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
export class RandomAllocationPreview {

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

  get orderedGroups(): TournamentGroupResponse[] {
    return [...(this.preview?.groups ?? [])]
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  get warnings(): string[] {
    return this.preview?.warnings ?? [];
  }

  get errors(): string[] {
    return this.preview?.errors ?? [];
  }

  get hasExistingAllocations(): boolean {
    return this.existingAllocatedTeams > 0;
  }

  // ==========================================
  // 3. GROUP AND LEAGUE MATCH STATISTICS
  // ==========================================

  getOrderedTeams(group: TournamentGroupResponse): TournamentGroupTeamResponse[] {
    return [...group.teams].sort((a, b) => a.displayOrder - b.displayOrder);
  }

  getGroupLeagueMatches(group: TournamentGroupResponse): number {
    const count = group.teams.length;
    return count * (count - 1) / 2;
  }

  get totalLeagueMatches(): number {
    return this.orderedGroups.reduce(
      (total, group) => total + this.getGroupLeagueMatches(group), 0
    );
  }

  get allocationProgress(): number {
    const total = this.preview?.totalEligibleTeams ?? 0;
    return total > 0
      ? Math.round((this.preview!.totalAllocatedTeams / total) * 100)
      : 0;
  }

  // ==========================================
  // 4. PREVIEW CONSISTENCY CHECKS
  // ==========================================

  get previewValid(): boolean {
    const p = this.preview;
    if (!p || !p.previewSuccessful || this.errors.length > 0 ||
        !p.balancedGroupSizes || !Number.isSafeInteger(p.randomSeed) ||
        !Number.isSafeInteger(p.expectedVersion) || p.expectedVersion < 0 ||
        p.totalGroups < 2 || p.groups.length !== p.totalGroups ||
        p.totalUnallocatedTeams !== 0 ||
        p.totalAllocatedTeams !== p.totalEligibleTeams) {
      return false;
    }

    const groupIds = new Set<string>();
    const teamIds = new Set<string>();
    const sizes: number[] = [];

    for (const group of p.groups) {
      if (!group.id || groupIds.has(group.id) ||
          group.configurationId !== p.configurationId ||
          group.teams.length !== group.totalTeams || group.totalTeams < 2) {
        return false;
      }
      groupIds.add(group.id);
      sizes.push(group.teams.length);
      const orders = new Set<number>();
      for (const team of group.teams) {
        if (!team.tournamentTeamId || teamIds.has(team.tournamentTeamId) ||
            team.groupId !== group.id || team.configurationId !== p.configurationId ||
            team.status !== 'ACTIVE' || !Number.isInteger(team.displayOrder) ||
            team.displayOrder < 1 || orders.has(team.displayOrder)) {
          return false;
        }
        teamIds.add(team.tournamentTeamId);
        orders.add(team.displayOrder);
      }
    }

    return teamIds.size === p.totalEligibleTeams &&
      Math.max(...sizes) - Math.min(...sizes) <= 1;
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
