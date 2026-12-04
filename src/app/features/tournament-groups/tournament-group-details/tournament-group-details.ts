import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectorRef, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, Subscription, distinctUntilChanged, map, switchMap, Observable } from 'rxjs';

import { TournamentService } from '../../../core/services/tournament';
import { GroupForm, GroupFormValue } from '../components/group-form/group-form';
import { RandomAllocationPreview } from '../components/random-allocation-preview/random-allocation-preview';
import { ConfigurationValidation } from '../components/configuration-validation/configuration-validation';
import { ManualAllocation } from '../components/manual-allocation/manual-allocation';
import { TournamentGroupService } from '../../../core/services/tournament-group';
import {
  TournamentGroupAllocationItemRequest,
  TournamentGroupConfigurationResponse,
  TournamentGroupEligibleTeamResponse,
  TournamentGroupResponse,
  TournamentGroupRandomAllocationPreviewResponse,
  TournamentGroupValidationResponse
} from '../../../core/models/tournament-group.model';

@Component({
  selector: 'app-tournament-group-details',
  standalone: true,
  imports: [CommonModule, RouterLink, GroupForm, ManualAllocation, RandomAllocationPreview, ConfigurationValidation],
  templateUrl: './tournament-group-details.html',
  styleUrl: './tournament-group-details.scss'
})
export class TournamentGroupDetails implements OnInit {

  // =====================================
  // 1. DEPENDENCY INJECTION
  // =====================================
  private readonly route = inject(ActivatedRoute);
  private readonly tournamentService = inject(TournamentService);
  private readonly groupService = inject(TournamentGroupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  // =====================================
  // 2. COMPONENT STATE
  // =====================================
  configurationId = '';
  configuration: TournamentGroupConfigurationResponse | null = null;
  eligibleTeams: TournamentGroupEligibleTeamResponse[] = [];
  unallocatedTeams: TournamentGroupEligibleTeamResponse[] = [];
  isLoading = false;
  errorMessage = '';
  maximumGroups = 0;
  showGroupForm = false;
  showManualAllocation = false;
  showRandomAllocation = false;
  randomPreview: TournamentGroupRandomAllocationPreviewResponse | null = null;
  isRandomPreviewLoading = false;
  randomPreviewErrorMessage = '';
  private randomPreviewVersion: number | null = null;
  private randomPreviewSubscription?: Subscription;
  private randomPreviewRequestId = 0;
  allocationErrorMessage = '';
  private allocationVersion: number | null = null;
  editingGroup: TournamentGroupResponse | null = null;
  validationResult: TournamentGroupValidationResponse | null = null;
  isValidating = false;
  isReopening = false;
  validationErrorMessage = '';
  isSubmitting = false;
  deletingGroupId: string | null = null;
  groupErrorMessage = '';
  successMessage = '';
  requiresRefresh = false;
  private mutationSubscription?: Subscription;
  private loadSubscription?: Subscription;
  private requestVersion = 0;

  // =====================================
  // 3. COMPONENT INITIALIZATION
  // =====================================
  ngOnInit(): void {
    this.route.paramMap.pipe(
      map(params => params.get('configurationId') ?? ''),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(id => {
      this.mutationSubscription?.unsubscribe();
      this.isSubmitting = false;
      this.isValidating = false;
      this.isReopening = false;
      this.deletingGroupId = null;
      this.successMessage = '';
      this.configurationId = id;
      this.loadConfiguration();
    });
  }

  // =====================================
  // 4. LOAD CONFIGURATION AND TEAM DATA
  // =====================================
  loadConfiguration(retainValidation = false): void {
    if (this.isMutating) return;
    if (!retainValidation) this.validationResult = null;
    this.validationErrorMessage = '';
    this.closeGroupForm();
    this.closeManualAllocation();
    this.closeRandomAllocation();
    this.requiresRefresh = false;
    this.maximumGroups = 0;
    const requestVersion = ++this.requestVersion;
    this.loadSubscription?.unsubscribe();
    this.configuration = null;
    this.eligibleTeams = [];
    this.unallocatedTeams = [];
    this.errorMessage = '';
    this.isLoading = false;

    const id = this.configurationId;
    if (!id) {
      this.errorMessage = 'Invalid group configuration ID.';
      this.cdr.markForCheck();
      return;
    }

    this.isLoading = true;
    this.cdr.markForCheck();
    this.loadSubscription = forkJoin({
      configuration: this.groupService.getConfiguration(id),
      eligibleTeams: this.groupService.getEligibleTeams(id)
    }).pipe(
      switchMap(result => this.tournamentService.getTournamentById(
        result.configuration.tournamentId
      ).pipe(map(tournament => ({ ...result, tournament })))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: ({ configuration, eligibleTeams, tournament }) => {
        if (requestVersion !== this.requestVersion) return;
        this.maximumGroups = Math.floor(tournament.maxTeams / 2);
        this.configuration = configuration;
        this.eligibleTeams = eligibleTeams;
        this.unallocatedTeams = eligibleTeams.filter(team => !team.allocated);
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: (error: unknown) => {
        if (requestVersion !== this.requestVersion) return;
        this.isLoading = false;
        this.errorMessage = this.getErrorMessage(error);
        this.cdr.markForCheck();
      }
    });
  }

  // =====================================
  // 5. CONFIGURATION LIFECYCLE STATE
  // =====================================
  get isDraft(): boolean {
    return this.configuration?.status === 'DRAFT';
  }

  get isReady(): boolean {
    return this.configuration?.status === 'READY';
  }

  get isLocked(): boolean {
    return this.configuration?.status === 'LOCKED';
  }

  get canManageGroups(): boolean {
    return !this.showManualAllocation && !this.showRandomAllocation && this.canModifyConfiguration;
  }

  private get canModifyConfiguration(): boolean {
    return this.isDraft && !this.isLoading && !this.errorMessage &&
      !this.isMutating && !this.requiresRefresh && !this.hasRosterMismatch &&
      Number.isSafeInteger(this.configuration?.version) && (this.configuration?.version ?? -1) >= 0;
  }

  get tournamentId(): string {
    return this.configuration?.tournamentId ?? '';
  }

  // =====================================
  // 6. GROUP AND ALLOCATION SUMMARY
  // =====================================
  get groups(): TournamentGroupResponse[] {
    return this.configuration?.groups ?? [];
  }

  get allocatedEligibleTeams(): number {
    const config = this.configuration;
    if (!config) return 0;
    return Math.max(0, Math.min(config.totalEligibleTeams,
      config.totalEligibleTeams - config.totalUnallocatedTeams));
  }

  get allocationProgress(): number {
    const total = this.configuration?.totalEligibleTeams ?? 0;
    return total > 0 ? Math.round(this.allocatedEligibleTeams * 100 / total) : 0;
  }

  get hasIneligibleAllocations(): boolean {
    return (this.configuration?.totalAllocatedTeams ?? 0) > this.allocatedEligibleTeams;
  }

  get hasRosterMismatch(): boolean {
    const config = this.configuration;
    if (!config) return false;
    const assignments = new Map(this.groups.flatMap(group =>
      group.teams.map(team => [team.tournamentTeamId, group.id] as const)));
    return config.totalEligibleTeams !== this.eligibleTeams.length ||
      config.totalUnallocatedTeams !== this.unallocatedTeams.length ||
      this.eligibleTeams.some(team =>
        (assignments.get(team.tournamentTeamId) ?? null) !== team.groupId ||
        team.allocated !== assignments.has(team.tournamentTeamId));
  }

  // =====================================
  // 7. LEAGUE MATCH ESTIMATION
  // =====================================
  getGroupLeagueMatches(group: TournamentGroupResponse): number {
    const count = group.teams.filter(team => team.status === 'ACTIVE').length;
    return count * (count - 1) / 2;
  }

  get totalLeagueMatches(): number {
    return this.groups.reduce((total, group) => total + this.getGroupLeagueMatches(group), 0);
  }

  // =====================================
  // 8. REFRESH AND ERROR HANDLING
  // =====================================
  refreshConfiguration(): void {
    if (!this.isLoading && !this.isMutating) {
      if (this.showManualAllocation && !window.confirm(
        'Refreshing will discard any unsaved allocation changes. Continue?'
      )) return;
      this.successMessage = '';
      this.loadConfiguration();
    }
  }

  // =====================================
  // 9. GROUP MANAGEMENT STATE AND FORM
  // =====================================
  get isMutating(): boolean {
    return this.isSubmitting || this.isValidating || this.isReopening || this.deletingGroupId !== null;
  }

  get canAddGroup(): boolean {
    return this.canManageGroups && !this.showGroupForm && this.groups.length < this.maximumGroups;
  }

  canEditGroup(group: TournamentGroupResponse): boolean {
    return this.canManageGroups && !this.showGroupForm && this.groups.some(item => item.id === group.id);
  }

  canDeleteGroup(group: TournamentGroupResponse): boolean {
    return this.canEditGroup(group) && this.groups.length > 2 &&
      group.totalTeams === 0 && group.teams.length === 0;
  }

  openAddGroup(): void {
    if (!this.canAddGroup) return;
    this.editingGroup = null;
    this.groupErrorMessage = '';
    this.successMessage = '';
    this.showGroupForm = true;
  }

  openEditGroup(group: TournamentGroupResponse): void {
    if (!this.canEditGroup(group)) return;
    this.editingGroup = this.groups.find(item => item.id === group.id) ?? null;
    this.groupErrorMessage = '';
    this.successMessage = '';
    this.showGroupForm = true;
  }

  closeGroupForm(): void {
    if (this.isMutating) return;
    this.showGroupForm = false;
    this.editingGroup = null;
    this.groupErrorMessage = '';
  }

  // =====================================
  // 10. CREATE AND UPDATE GROUP
  // =====================================
  saveGroup(value: GroupFormValue): void {
    const config = this.configuration;
    if (!config || !this.canManageGroups || !this.showGroupForm) return;
    const editing = this.editingGroup;
    if (editing ? !this.groups.some(group => group.id === editing.id) :
      this.groups.length >= this.maximumGroups) return;
    const name = value.name.trim();
    const description = value.description?.trim() || null;
    if (!name || name.length > 100 || (description?.length ?? 0) > 500 ||
      !Number.isInteger(value.displayOrder) || value.displayOrder < 1 ||
      value.displayOrder > 2147483647 || this.groups.some(group => group.id !== editing?.id &&
        (group.name.trim().toLowerCase() === name.toLowerCase() || group.displayOrder === value.displayOrder))) {
      this.groupErrorMessage = 'Enter a valid, unique group name and display order.';
      return;
    }
    const request = { name, description, displayOrder: value.displayOrder, expectedVersion: config.version };
    this.isSubmitting = true;
    this.executeMutation(editing ? this.groupService.updateGroup(config.id, editing.id, request) :
      this.groupService.createGroup(config.id, request), editing ? 'Group updated successfully.' : 'Group added successfully.');
  }

  // =====================================
  // 11. DELETE GROUP
  // =====================================
  deleteGroup(group: TournamentGroupResponse): void {
    const config = this.configuration;
    if (!config || !this.canDeleteGroup(group)) return;
    if (!window.confirm(`Delete "${group.name}"? This action cannot be undone.`)) return;
    this.deletingGroupId = group.id;
    this.executeMutation(this.groupService.deleteGroup(config.id, group.id, config.version), 'Group deleted successfully.');
  }

  // =====================================
  // 12. MUTATION RESULT AND VERSION HANDLING
  // =====================================
  private executeMutation<T>(operation: Observable<T>, message: string, allocation = false): void {
    this.groupErrorMessage = '';
    this.allocationErrorMessage = '';
    this.successMessage = '';
    this.cdr.markForCheck();
    this.mutationSubscription = operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.deletingGroupId = null;
        this.successMessage = message;
        this.loadConfiguration();
      },
      error: (error: unknown) => {
        this.isSubmitting = false;
        this.deletingGroupId = null;
        this.requiresRefresh = error instanceof HttpErrorResponse &&
          (error.status === 409 || error.status === 0 || error.status >= 500);
        let message = error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
          ? error.error.message : allocation ? 'Unable to save team allocation.' : 'Unable to save group changes.';
        if (this.requiresRefresh) message += ' Refresh the configuration before trying again. Copy any unsaved changes first.';
        if (allocation) this.allocationErrorMessage = message;
        else this.groupErrorMessage = message;
        this.cdr.markForCheck();
      }
    });
  }

  // =====================================
  // 13. API ERROR MESSAGE
  // =====================================
  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (typeof error.error?.message === 'string' && error.error.message.trim()) {
        return error.error.message;
      }
      if (error.status === 404) return 'Group configuration not found.';
      if (error.status === 0) return 'Unable to connect to the server. Please try again.';
    }
    return 'Unable to load group configuration details. Please try again.';
  }

  // =====================================
  // 14. MANUAL ALLOCATION EDITOR
  // =====================================
  get canOpenManualAllocation(): boolean {
    return this.canModifyConfiguration && !this.showGroupForm &&
      !this.showManualAllocation && !this.showRandomAllocation && this.groups.length >= 2;
  }

  get allocationSubmissionBlocked(): boolean {
    return !this.canModifyConfiguration || !this.showManualAllocation || this.showRandomAllocation ||
      this.configuration?.version !== this.allocationVersion;
  }

  openManualAllocation(): void {
    if (!this.canOpenManualAllocation || !this.configuration) return;
    this.allocationVersion = this.configuration.version;
    this.allocationErrorMessage = '';
    this.groupErrorMessage = '';
    this.successMessage = '';
    this.showManualAllocation = true;
  }

  closeManualAllocation(): void {
    if (this.isMutating) return;
    this.showManualAllocation = false;
    this.allocationVersion = null;
    this.allocationErrorMessage = '';
  }

  // =====================================
  // 15. SAVE COMPLETE MANUAL ALLOCATION
  // =====================================
  saveAllocation(items: TournamentGroupAllocationItemRequest[]): void {
    const config = this.configuration;
    if (!config || this.allocationSubmissionBlocked || this.showGroupForm) return;

    const groupIds = new Set(this.groups.map(group => group.id));
    const eligibleIds = new Set(this.eligibleTeams.filter(team =>
      team.status === 'ACTIVE').map(team => team.tournamentTeamId));
    const seenGroups = new Set<string>();
    const seenTeams = new Set<string>();
    let valid = items.length === groupIds.size && groupIds.size >= 2;

    for (const item of items) {
      if (!groupIds.has(item.groupId) || seenGroups.has(item.groupId)) valid = false;
      seenGroups.add(item.groupId);
      for (const id of item.tournamentTeamIds) {
        if (!eligibleIds.has(id) || seenTeams.has(id)) valid = false;
        seenTeams.add(id);
      }
    }

    if (!valid) {
      this.allocationErrorMessage = 'Invalid group or team assignments. Review the allocation before saving.';
      return;
    }

    this.isSubmitting = true;
    this.executeMutation(this.groupService.saveManualAllocation(config.id, {
      expectedVersion: config.version,
      groups: items
    }), 'Manual team allocation saved successfully.', true);
  }

  // =====================================
  // 16. RANDOM ALLOCATION PREVIEW EDITOR
  // =====================================
  get minimumRandomEligibleTeams(): number {
    return this.groups.length * 2;
  }

  get canOpenRandomAllocation(): boolean {
    return this.canModifyConfiguration && !this.showGroupForm &&
      !this.showManualAllocation && !this.showRandomAllocation &&
      this.groups.length >= 2 &&
      this.eligibleTeams.filter(team => team.status === 'ACTIVE').length >=
        this.minimumRandomEligibleTeams;
  }

  get randomPreviewSubmissionBlocked(): boolean {
    return !this.canModifyConfiguration || !this.showRandomAllocation ||
      this.showGroupForm || this.showManualAllocation ||
      this.configuration?.version !== this.randomPreviewVersion;
  }

  openRandomAllocation(): void {
    if (!this.canOpenRandomAllocation || !this.configuration) return;
    this.randomPreviewVersion = this.configuration.version;
    this.showRandomAllocation = true;
    this.successMessage = '';
    this.groupErrorMessage = '';
    this.randomPreviewErrorMessage = '';
    this.generateRandomPreview();
  }

  closeRandomAllocation(): void {
    if (this.isMutating) return;
    ++this.randomPreviewRequestId;
    this.randomPreviewSubscription?.unsubscribe();
    this.isRandomPreviewLoading = false;
    this.showRandomAllocation = false;
    this.randomPreview = null;
    this.randomPreviewVersion = null;
    this.randomPreviewErrorMessage = '';
    this.cdr.markForCheck();
  }

  // =====================================
  // 17. GENERATE AND REGENERATE PREVIEW
  // =====================================
  generateRandomPreview(): void {
    const config = this.configuration;
    if (!config || this.randomPreviewSubmissionBlocked || this.isRandomPreviewLoading) return;
    const requestId = ++this.randomPreviewRequestId;
    this.randomPreviewSubscription?.unsubscribe();
    this.randomPreview = null;
    this.randomPreviewErrorMessage = '';
    this.isRandomPreviewLoading = true;
    this.cdr.markForCheck();

    // Omit the seed so the backend generates a fresh draw.
    this.randomPreviewSubscription = this.groupService.previewRandomAllocation(config.id, {
      expectedVersion: config.version
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: preview => {
        if (requestId !== this.randomPreviewRequestId) return;
        this.isRandomPreviewLoading = false;
        if (!this.matchesRandomPreviewSnapshot(preview)) {
          this.requiresRefresh = true;
          this.randomPreviewErrorMessage = 'Preview does not match the current configuration or eligible roster. Refresh before trying again.';
        } else {
          this.randomPreview = preview;
        }
        this.cdr.markForCheck();
      },
      error: (error: unknown) => {
        if (requestId !== this.randomPreviewRequestId) return;
        this.isRandomPreviewLoading = false;
        this.requiresRefresh = error instanceof HttpErrorResponse &&
          (error.status === 409 || error.status === 404);
        this.randomPreviewErrorMessage = error instanceof HttpErrorResponse &&
          typeof error.error?.message === 'string' ? error.error.message :
          'Unable to generate random allocation preview. Please try again.';
        if (this.requiresRefresh) this.randomPreviewErrorMessage += ' Refresh the configuration before trying again.';
        this.cdr.markForCheck();
      }
    });
  }

  // =====================================
  // 18. VERIFY PREVIEW AGAINST LOADED SNAPSHOT
  // =====================================
  private matchesRandomPreviewSnapshot(preview: TournamentGroupRandomAllocationPreviewResponse): boolean {
    const config = this.configuration;
    if (!config || !preview || preview.configurationId !== config.id ||
        preview.expectedVersion !== config.version ||
        preview.expectedVersion !== this.randomPreviewVersion ||
        !Array.isArray(preview.groups) || !Array.isArray(preview.errors) ||
        !Array.isArray(preview.warnings)) return false;
    // Structured unsuccessful previews may carry validation messages only.
    if (!preview.previewSuccessful) return true;

    const groups = new Map(this.groups.map(group => [group.id, group]));
    const eligible = new Map(this.eligibleTeams.filter(team => team.status === 'ACTIVE')
      .map(team => [team.tournamentTeamId, team]));
    if (groups.size !== this.groups.length || eligible.size !== this.eligibleTeams.length ||
        preview.totalGroups !== groups.size || preview.groups.length !== groups.size ||
        preview.totalEligibleTeams !== eligible.size || preview.totalAllocatedTeams !== eligible.size ||
        preview.totalUnallocatedTeams !== 0 || !preview.balancedGroupSizes ||
        !Number.isSafeInteger(preview.randomSeed) || preview.errors.length > 0) return false;

    const seenGroups = new Set<string>();
    const seenTeams = new Set<string>();
    const sizes: number[] = [];
    for (const group of preview.groups) {
      const original = groups.get(group.id);
      if (!original || seenGroups.has(group.id) || group.configurationId !== config.id ||
          group.displayOrder !== original.displayOrder || group.name !== original.name ||
          !Array.isArray(group.teams) || group.teams.length !== group.totalTeams ||
          group.teams.length < 2) return false;
      seenGroups.add(group.id);
      sizes.push(group.teams.length);
      const orders = new Set<number>();
      for (const team of group.teams) {
        const originalTeam = eligible.get(team.tournamentTeamId);
        if (!originalTeam || seenTeams.has(team.tournamentTeamId) ||
            team.teamId !== originalTeam.teamId || team.status !== 'ACTIVE' ||
            team.configurationId !== config.id || team.groupId !== group.id ||
            !Number.isInteger(team.displayOrder) || team.displayOrder < 1 ||
            team.displayOrder > group.teams.length || orders.has(team.displayOrder)) return false;
        seenTeams.add(team.tournamentTeamId);
        orders.add(team.displayOrder);
      }
    }
    return seenTeams.size === eligible.size && seenGroups.size === groups.size &&
      sizes.length >= 2 && Math.max(...sizes) - Math.min(...sizes) <= 1;
  }

  // =====================================
  // 19. CONFIRM RANDOM ALLOCATION
  // =====================================
  confirmRandomAllocation(): void {
    const config = this.configuration;
    const preview = this.randomPreview;
    if (!config || !preview || this.randomPreviewSubmissionBlocked ||
        this.isRandomPreviewLoading || this.randomPreviewErrorMessage ||
        !preview.previewSuccessful) return;

    if (!this.matchesRandomPreviewSnapshot(preview)) {
      this.requiresRefresh = true;
      this.randomPreviewErrorMessage = 'The preview is no longer valid. Refresh the configuration before confirming.';
      this.cdr.markForCheck();
      return;
    }

    const groups: TournamentGroupAllocationItemRequest[] = [...preview.groups]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map(group => ({
        groupId: group.id,
        tournamentTeamIds: [...group.teams]
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map(team => team.tournamentTeamId)
      }));

    const message = config.totalAllocatedTeams > 0
      ? `Confirm random allocation? This will replace all ${config.totalAllocatedTeams} previously saved team assignments.`
      : `Confirm random allocation for all ${preview.totalAllocatedTeams} teams?`;
    if (!window.confirm(message)) return;

    this.isSubmitting = true;
    this.randomPreviewErrorMessage = '';
    this.successMessage = '';
    this.cdr.markForCheck();

    this.mutationSubscription = this.groupService.confirmRandomAllocation(config.id, {
      expectedVersion: preview.expectedVersion,
      randomSeed: preview.randomSeed,
      groups
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.successMessage = 'Random team allocation confirmed successfully.';
        this.loadConfiguration();
      },
      error: (error: unknown) => {
        this.isSubmitting = false;
        this.requiresRefresh = error instanceof HttpErrorResponse &&
          (error.status === 409 || error.status === 404 ||
           error.status === 0 || error.status >= 500);
        this.randomPreviewErrorMessage = error instanceof HttpErrorResponse &&
          typeof error.error?.message === 'string' && error.error.message.trim()
          ? error.error.message : 'Unable to confirm random allocation.';
        if (this.requiresRefresh) {
          this.randomPreviewErrorMessage += ' Refresh the configuration to verify saved assignments before trying again.';
        } else {
          this.randomPreviewErrorMessage += ' Regenerate the preview before trying again.';
        }
        this.cdr.markForCheck();
      }
    });
  }

  // =====================================
  // 20. CONFIGURATION VALIDATION STATE
  // =====================================
  get validationActionsBlocked(): boolean {
    const config = this.configuration;
    return !config || this.isLoading || !!this.errorMessage ||
      this.isMutating || this.requiresRefresh || this.hasRosterMismatch ||
      this.showGroupForm || this.showManualAllocation || this.showRandomAllocation ||
      this.isRandomPreviewLoading || !Number.isSafeInteger(config.version) || config.version < 0;
  }

  // =====================================
  // 21. VALIDATE CONFIGURATION
  // =====================================
  validateConfiguration(): void {
    const config = this.configuration;
    if (!config || !this.isDraft || this.validationActionsBlocked) return;
    this.validationResult = null;
    this.validationErrorMessage = '';
    this.successMessage = '';
    this.isValidating = true;
    this.cdr.markForCheck();

    this.mutationSubscription = this.groupService.validateConfiguration(config.id, {
      expectedVersion: config.version
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.isValidating = false;
        if (!result || result.configurationId !== config.id ||
            typeof result.configurationValid !== 'boolean' ||
            !Array.isArray(result.warnings) || !Array.isArray(result.errors) ||
            result.version !== config.version + (result.configurationValid ? 1 : 0) ||
            result.status !== (result.configurationValid ? 'READY' : 'DRAFT')) {
          this.requiresRefresh = true;
          this.validationErrorMessage = 'Unexpected validation response. Refresh to verify the saved configuration.';
        } else {
          this.validationResult = result;
          if (result.configurationValid) {
            this.successMessage = 'Configuration validated successfully.';
            this.loadConfiguration(true);
          }
        }
        this.cdr.markForCheck();
      },
      error: error => this.handleLifecycleError(error, 'Unable to validate configuration.')
    });
  }

  // =====================================
  // 22. REOPEN CONFIGURATION
  // =====================================
  reopenConfiguration(): void {
    const config = this.configuration;
    if (!config || !this.isReady || this.validationActionsBlocked) return;
    if (!window.confirm('Reopen this configuration for editing? Existing group assignments will be preserved.')) return;
    this.validationResult = null;
    this.validationErrorMessage = '';
    this.successMessage = '';
    this.isReopening = true;
    this.cdr.markForCheck();

    this.mutationSubscription = this.groupService.reopenConfiguration(config.id, {
      expectedVersion: config.version
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.isReopening = false;
        if (!result || result.id !== config.id || result.status !== 'DRAFT' ||
            result.version !== config.version + 1) {
          this.requiresRefresh = true;
          this.validationErrorMessage = 'Unexpected reopen response. Refresh to verify the saved configuration.';
        } else {
          this.successMessage = 'Configuration reopened successfully.';
          this.loadConfiguration();
        }
        this.cdr.markForCheck();
      },
      error: error => this.handleLifecycleError(error, 'Unable to reopen configuration.')
    });
  }

  // =====================================
  // 23. LIFECYCLE ERROR HANDLING
  // =====================================
  private handleLifecycleError(error: unknown, fallback: string): void {
    this.isValidating = false;
    this.isReopening = false;
    this.validationResult = null;
    this.requiresRefresh = !(error instanceof HttpErrorResponse) ||
      error.status === 409 || error.status === 404 || error.status === 0 || error.status >= 500;
    this.validationErrorMessage = error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string' && error.error.message.trim()
      ? error.error.message : fallback;
    if (this.requiresRefresh) {
      this.validationErrorMessage += ' Refresh the configuration before trying again.';
    }
    this.cdr.markForCheck();
  }

}
