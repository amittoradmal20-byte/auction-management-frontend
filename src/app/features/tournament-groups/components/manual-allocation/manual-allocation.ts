import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  TournamentGroupResponse,
  TournamentGroupEligibleTeamResponse,
  TournamentGroupAllocationItemRequest
} from '../../../../core/models/tournament-group.model';

@Component({
  selector: 'app-manual-allocation',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './manual-allocation.html',
  styleUrl: './manual-allocation.scss'
})
export class ManualAllocation implements OnChanges {

  // =====================================
  // 1. INPUTS AND OUTPUTS
  // =====================================
  @Input() groups: readonly TournamentGroupResponse[] = [];
  @Input() eligibleTeams: readonly TournamentGroupEligibleTeamResponse[] = [];
  @Input() isSubmitting = false;
  @Input() submissionBlocked = false;
  @Input() errorMessage = '';
  @Output() saveAllocation = new EventEmitter<TournamentGroupAllocationItemRequest[]>();
  @Output() cancelAllocation = new EventEmitter<void>();

  // =====================================
  // 2. LOCAL ALLOCATION STATE
  // =====================================
  private initialAssignments = new Map<string, string>();
  private assignments = new Map<string, string>();
  private initialized = false;
  snapshotChanged = false;
  snapshotError = '';
  ineligibleAllocationCount = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['groups'] || changes['eligibleTeams']) {
      if (this.initialized && this.hasUnsavedChanges) {
        this.snapshotChanged = true;
        return;
      }
      this.initializeAssignments();
    }
  }

  // =====================================
  // 3. INITIALIZE AND VERIFY SNAPSHOT
  // =====================================
  private initializeAssignments(): void {
    this.snapshotChanged = false;
    this.snapshotError = '';
    this.ineligibleAllocationCount = 0;
    const groupIds = new Set(this.groups.map(group => group.id));
    const eligibleIds = new Set(this.eligibleTeams.map(team => team.tournamentTeamId));
    const persisted = new Map<string, string>();
    const initial = new Map<string, string>();
    if (groupIds.size !== this.groups.length || eligibleIds.size !== this.eligibleTeams.length) {
      this.snapshotError = 'Duplicate groups or eligible teams detected. Refresh the configuration.';
    }
    for (const group of this.groups) {
      if (group.totalTeams !== group.teams.length) {
        this.snapshotError = 'Group team counts are inconsistent. Refresh the configuration.';
      }
      for (const team of group.teams) {
        if (persisted.has(team.tournamentTeamId) || team.groupId !== group.id) {
          this.snapshotError = 'Inconsistent saved allocations detected. Refresh the configuration.';
        }
        persisted.set(team.tournamentTeamId, group.id);
        if (!eligibleIds.has(team.tournamentTeamId)) this.ineligibleAllocationCount++;
      }
    }
    for (const team of this.eligibleTeams) {
      const groupId = team.groupId ?? '';
      if (team.status !== 'ACTIVE' || team.allocated !== Boolean(groupId) ||
          (groupId !== '' && !groupIds.has(groupId)) ||
          (persisted.get(team.tournamentTeamId) ?? '') !== groupId) {
        this.snapshotError = 'Eligible teams and saved allocations are inconsistent. Refresh the configuration.';
      }
      initial.set(team.tournamentTeamId, groupId);
    }
    this.initialAssignments = initial;
    this.assignments = new Map(initial);
    this.initialized = true;
  }

  // =====================================
  // 4. TEAM ASSIGNMENT OPERATIONS
  // =====================================
  getAssignment(tournamentTeamId: string): string {
    return this.assignments.get(tournamentTeamId) ?? '';
  }

  assignTeam(tournamentTeamId: string, groupId: string): void {
    if (this.controlsDisabled || !this.initialAssignments.has(tournamentTeamId)) return;
    if (groupId !== '' && !this.groups.some(group => group.id === groupId)) return;
    this.assignments.set(tournamentTeamId, groupId);
  }

  resetAssignments(): void {
    if (this.controlsDisabled) return;
    this.assignments = new Map(this.initialAssignments);
  }

  clearAllAssignments(): void {
    if (this.controlsDisabled || this.totalAllocatedTeams === 0) return;
    if (!window.confirm('Clear all team assignments? Changes will not be saved until you click Save Allocation.')) return;
    this.assignments = new Map<string, string>();
    for (const team of this.eligibleTeams) {
      this.assignments.set(team.tournamentTeamId, '');
    }
  }

  // =====================================
  // 5. LIVE ALLOCATION STATISTICS
  // =====================================
  get orderedGroups(): TournamentGroupResponse[] {
    return [...this.groups].sort((a, b) => a.displayOrder - b.displayOrder);
  }

  get totalEligibleTeams(): number { return this.eligibleTeams.length; }
  get totalAllocatedTeams(): number {
    return this.eligibleTeams.filter(team => this.getAssignment(team.tournamentTeamId) !== '').length;
  }
  get totalUnallocatedTeams(): number { return this.totalEligibleTeams - this.totalAllocatedTeams; }
  get allocationProgress(): number {
    return this.totalEligibleTeams ? Math.round(this.totalAllocatedTeams * 100 / this.totalEligibleTeams) : 0;
  }
  getGroupTeamCount(groupId: string): number {
    return this.eligibleTeams.filter(team => this.getAssignment(team.tournamentTeamId) === groupId).length;
  }
  getGroupLeagueMatches(groupId: string): number {
    const count = this.getGroupTeamCount(groupId);
    return count * (count - 1) / 2;
  }
  get totalLeagueMatches(): number {
    return this.groups.reduce((total, group) => total + this.getGroupLeagueMatches(group.id), 0);
  }
  get minimumGroupSizeSatisfied(): boolean {
    return this.groups.length >= 2 && this.groups.every(group => this.getGroupTeamCount(group.id) >= 2);
  }
  get allTeamsAllocated(): boolean {
    return this.totalEligibleTeams > 0 && this.totalUnallocatedTeams === 0;
  }
  get balancedGroupSizes(): boolean {
    const counts = this.groups.map(group => this.getGroupTeamCount(group.id));
    return counts.length >= 2 && Math.max(...counts) - Math.min(...counts) <= 1;
  }

  // =====================================
  // 6. CHANGE TRACKING AND VALIDATION
  // =====================================
  get hasUnsavedChanges(): boolean {
    return [...this.initialAssignments].some(([id, groupId]) => this.getAssignment(id) !== groupId);
  }
  get controlsDisabled(): boolean {
    return this.isSubmitting || this.submissionBlocked || this.snapshotChanged || !!this.snapshotError;
  }
  get canSubmit(): boolean {
    return this.initialized && !this.controlsDisabled && this.groups.length >= 2 &&
      (this.hasUnsavedChanges || this.ineligibleAllocationCount > 0);
  }

  // =====================================
  // 7. COMPLETE REPLACEMENT PAYLOAD
  // =====================================
  private buildAllocationItems(): TournamentGroupAllocationItemRequest[] {
    return this.orderedGroups.map(group => {
      const ids = new Set(this.eligibleTeams.filter(team =>
        this.getAssignment(team.tournamentTeamId) === group.id).map(team => team.tournamentTeamId));
      const tournamentTeamIds: string[] = [];
      // Keep existing team order, then append newly assigned teams in roster order.
      for (const team of [...group.teams].sort((a, b) => a.displayOrder - b.displayOrder)) {
        if (ids.delete(team.tournamentTeamId)) tournamentTeamIds.push(team.tournamentTeamId);
      }
      for (const team of this.eligibleTeams) {
        if (ids.delete(team.tournamentTeamId)) tournamentTeamIds.push(team.tournamentTeamId);
      }
      return { groupId: group.id, tournamentTeamIds };
    });
  }

  // =====================================
  // 8. SAVE AND CANCEL
  // =====================================
  submitAllocation(): void {
    if (!this.canSubmit) return;
    if (this.ineligibleAllocationCount > 0 && !window.confirm(
      `Saving will remove ${this.ineligibleAllocationCount} previously allocated ineligible team(s). Continue?`
    )) return;
    this.saveAllocation.emit(this.buildAllocationItems());
  }

  cancel(): void {
    if (this.isSubmitting) return;
    if (this.hasUnsavedChanges && !window.confirm('Discard unsaved allocation changes?')) return;
    this.cancelAllocation.emit();
  }
}
