import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import {
  TournamentGroupResponse,
  TournamentGroupEligibleTeamResponse,
  TournamentGroupAllocationItemRequest
} from '../../../../core/models/tournament-group.model';

@Component({
  selector: 'app-manual-allocation',
  standalone: true,
  imports: [CommonModule, FormsModule],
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
  snapshotGroups: readonly TournamentGroupResponse[] = [];
  snapshotTeams: readonly TournamentGroupEligibleTeamResponse[] = [];
  searchTerm = '';
  allocationFilter = 'ALL';
  groupFilter = '';
  private groupCounts = new Map<string, number>();
  private allocatedCount = 0;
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
      this.snapshotGroups = this.groups.map(group => ({ ...group, teams: group.teams.map(team => ({ ...team })) }));
      this.snapshotTeams = this.eligibleTeams.map(team => ({ ...team }));
      this.groupFilter = '';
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
    const groupIds = new Set(this.snapshotGroups.map(group => group.id));
    const eligibleIds = new Set(this.snapshotTeams.map(team => team.tournamentTeamId));
    const persisted = new Map<string, string>();
    const initial = new Map<string, string>();
    if (this.snapshotGroups.some(group => !group.id?.trim()) ||
        this.snapshotTeams.some(team => !team.tournamentTeamId?.trim()) || groupIds.size !== this.snapshotGroups.length || eligibleIds.size !== this.snapshotTeams.length) {
      this.snapshotError = 'Duplicate groups or eligible teams detected. Refresh the configuration.';
    }
    for (const group of this.snapshotGroups) {
      if (group.totalTeams !== group.teams.length) {
        this.snapshotError = 'Group team counts are inconsistent. Refresh the configuration.';
      }
      for (const team of group.teams) {
        if (!team.tournamentTeamId?.trim() || persisted.has(team.tournamentTeamId) || team.groupId !== group.id) {
          this.snapshotError = 'Inconsistent saved allocations detected. Refresh the configuration.';
        }
        persisted.set(team.tournamentTeamId, group.id);
        if (!eligibleIds.has(team.tournamentTeamId)) this.ineligibleAllocationCount++;
      }
    }
    for (const team of this.snapshotTeams) {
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
    this.recalculateCounts();
  }

  // =====================================
  // 4. TEAM ASSIGNMENT OPERATIONS
  // =====================================
  getAssignment(tournamentTeamId: string): string {
    return this.assignments.get(tournamentTeamId) ?? '';
  }

  assignTeam(tournamentTeamId: string, groupId: string): void {
    if (this.controlsDisabled || !this.initialAssignments.has(tournamentTeamId)) return;
    if (groupId !== '' && !this.snapshotGroups.some(group => group.id === groupId)) return;
    this.assignments.set(tournamentTeamId, groupId);
    this.recalculateCounts();
  }

  resetAssignments(): void {
    if (this.controlsDisabled || !this.hasUnsavedChanges) return;
    if (!window.confirm('Restore saved assignments and discard local changes?')) return;
    this.assignments = new Map(this.initialAssignments);
    this.recalculateCounts();
  }

  clearAllAssignments(): void {
    if (this.controlsDisabled || this.totalAllocatedTeams === 0) return;
    if (!window.confirm('Clear all team assignments? Changes will not be saved until you click Save Allocation.')) return;
    this.assignments = new Map<string, string>();
    for (const team of this.snapshotTeams) {
      this.assignments.set(team.tournamentTeamId, '');
    }
    this.recalculateCounts();
  }

  // =====================================
  // 5. LIVE ALLOCATION STATISTICS
  // =====================================
  private recalculateCounts(): void {
    this.groupCounts = new Map(this.snapshotGroups.map(group => [group.id, 0]));
    this.allocatedCount = 0;
    for (const team of this.snapshotTeams) {
      const groupId = this.getAssignment(team.tournamentTeamId);
      if (groupId && this.groupCounts.has(groupId)) {
        this.groupCounts.set(groupId, (this.groupCounts.get(groupId) ?? 0) + 1);
        this.allocatedCount++;
      }
    }
  }

  get visibleTeams(): readonly TournamentGroupEligibleTeamResponse[] {
    const query = this.searchTerm.trim().toLowerCase();
    return this.snapshotTeams.filter(team => {
      const groupId = this.getAssignment(team.tournamentTeamId);
      return (!query || `${team.teamName} ${team.teamShortName ?? ''}`.toLowerCase().includes(query)) &&
        (this.allocationFilter === 'ALL' || (this.allocationFilter === 'ALLOCATED' ? !!groupId : !groupId)) &&
        (!this.groupFilter || groupId === this.groupFilter);
    });
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.allocationFilter = 'ALL';
    this.groupFilter = '';
  }

  get orderedGroups(): TournamentGroupResponse[] {
    return [...this.snapshotGroups].sort((a, b) => a.displayOrder - b.displayOrder);
  }

  get totalEligibleTeams(): number { return this.snapshotTeams.length; }
  get totalAllocatedTeams(): number {
    return this.allocatedCount;
  }
  get totalUnallocatedTeams(): number { return this.totalEligibleTeams - this.totalAllocatedTeams; }
  get allocationProgress(): number {
    return this.totalEligibleTeams ? Math.round(this.totalAllocatedTeams * 100 / this.totalEligibleTeams) : 0;
  }
  getGroupTeamCount(groupId: string): number {
    return this.groupCounts.get(groupId) ?? 0;
  }
  getGroupLeagueMatches(groupId: string): number {
    const count = this.getGroupTeamCount(groupId);
    return count * (count - 1) / 2;
  }
  get totalLeagueMatches(): number {
    return this.snapshotGroups.reduce((total, group) => total + this.getGroupLeagueMatches(group.id), 0);
  }
  get minimumGroupSizeSatisfied(): boolean {
    return this.snapshotGroups.length >= 2 && this.snapshotGroups.every(group => this.getGroupTeamCount(group.id) >= 2);
  }
  get allTeamsAllocated(): boolean {
    return this.totalEligibleTeams > 0 && this.totalUnallocatedTeams === 0;
  }
  get balancedGroupSizes(): boolean {
    const counts = this.snapshotGroups.map(group => this.getGroupTeamCount(group.id));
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
    return this.initialized && !this.controlsDisabled && this.snapshotGroups.length >= 2 &&
      (this.hasUnsavedChanges || this.ineligibleAllocationCount > 0);
  }

  // =====================================
  // 7. COMPLETE REPLACEMENT PAYLOAD
  // =====================================
  private buildAllocationItems(): TournamentGroupAllocationItemRequest[] {
    return this.orderedGroups.map(group => {
      const ids = new Set(this.snapshotTeams.filter(team =>
        this.getAssignment(team.tournamentTeamId) === group.id).map(team => team.tournamentTeamId));
      const tournamentTeamIds: string[] = [];
      // Keep existing team order, then append newly assigned teams in roster order.
      for (const team of [...group.teams].sort((a, b) => a.displayOrder - b.displayOrder)) {
        if (ids.delete(team.tournamentTeamId)) tournamentTeamIds.push(team.tournamentTeamId);
      }
      for (const team of this.snapshotTeams) {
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
    const items = this.buildAllocationItems();
    const groupIds = new Set(this.snapshotGroups.map(group => group.id));
    const eligibleIds = new Set(this.snapshotTeams.filter(team => team.status === 'ACTIVE').map(team => team.tournamentTeamId));
    const seenGroups = new Set<string>();
    const seenTeams = new Set<string>();
    for (const item of items) {
      if (!groupIds.has(item.groupId) || seenGroups.has(item.groupId) ||
          item.tournamentTeamIds.some(id => {
            if (!eligibleIds.has(id) || seenTeams.has(id) || this.getAssignment(id) !== item.groupId) return true;
            seenTeams.add(id);
            return false;
          })) {
        this.snapshotError = 'Invalid allocation payload. Refresh the configuration.';
        return;
      }
      seenGroups.add(item.groupId);
    }
    if (seenGroups.size !== groupIds.size || seenTeams.size !== this.totalAllocatedTeams) {
      this.snapshotError = 'Incomplete allocation payload. Refresh the configuration.';
      return;
    }
    this.saveAllocation.emit(items);
  }

  cancel(): void {
    if (this.isSubmitting) return;
    if (this.hasUnsavedChanges && !window.confirm('Discard unsaved allocation changes?')) return;
    this.cancelAllocation.emit();
  }
}
