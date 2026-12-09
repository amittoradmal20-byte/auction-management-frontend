
import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  inject
} from '@angular/core';

import { CommonModule } from '@angular/common';

import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import {
  forkJoin,
  Subscription
} from 'rxjs';

import {
  MatchScheduleResponse
} from '../../../../core/models/match-schedule/match-schedule.model';

import {
  FixturePreferenceType,
  FixturePreferenceRequest,
  FixturePreferenceResponse
} from '../../../../core/models/match-schedule/match-schedule-fixture-preference.model';

import {
  TournamentGroupResponse,
  TournamentGroupTeamResponse,
  TournamentGroupConfigurationResponse,
  TournamentGroupAllocationResponse
} from '../../../../core/models/tournament-group.model';

import {
  MatchScheduleFixturePreferenceService
} from '../../../../core/services/match-schedule-fixture-preference';

import {
  TournamentGroupService
} from '../../../../core/services/tournament-group';


@Component({
  selector: 'app-fixture-preference-management',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule
  ],
  templateUrl: './fixture-preference-management.html',
  styleUrl: './fixture-preference-management.scss'
})
export class FixturePreferenceManagement
  implements OnChanges, OnDestroy {

  // ==========================================
  // 1. DEPENDENCY INJECTION
  // ==========================================

  private readonly fb = inject(FormBuilder);

  private readonly preferenceService =
    inject(MatchScheduleFixturePreferenceService);

  private readonly groupService =
    inject(TournamentGroupService);


  // ==========================================
  // 2. COMPONENT INPUTS
  // ==========================================

  @Input({ required: true })
  schedule!: MatchScheduleResponse;

  @Input()
  actionsBlocked = false;

  @Input()
  fixturesVerified = false;

  @Input()
  generatedFixtureCount = 0;


  // ==========================================
  // 3. COMPONENT OUTPUTS
  // ==========================================

  @Output()
  preferencesChanged = new EventEmitter<void>();

  @Output()
  dirtyStateChanged = new EventEmitter<boolean>();

  @Output()
  busyStateChanged = new EventEmitter<boolean>();

  @Output()
  verificationChanged = new EventEmitter<boolean>();


  // ==========================================
  // 4. COMPONENT STATE
  // ==========================================

  groups: TournamentGroupResponse[] = [];

  preferences: FixturePreferenceResponse[] = [];

  selectedGroupTeams: TournamentGroupTeamResponse[] = [];

  totalLeagueMatches = 0;

  loading = false;

  saving = false;

  deleting = false;

  verified = false;

  formVisible = false;

  editingPreferenceId: string | null = null;

  pendingDeletePreference: FixturePreferenceResponse | null = null;

  errorMessage = '';

  successMessage = '';

  formErrorMessage = '';

  private destroyed = false;

  private revision = 0;

  private loadSubscription?: Subscription;

  private mutationSubscription?: Subscription;

  private readonly formSubscriptions = new Subscription();


  // ==========================================
  // 5. PREFERENCE FORM
  // ==========================================

  readonly preferenceForm = this.fb.nonNullable.group({

    groupId: [
      '',
      Validators.required
    ],

    team1Id: [
      '',
      Validators.required
    ],

    team2Id: [
      '',
      Validators.required
    ],

    preferenceType: this.fb.nonNullable.control<FixturePreferenceType>(
      'MATCH_POSITION_RANGE',
      Validators.required
    ),

    minimumPosition: this.fb.control<number | null>(
      null,
      [
        Validators.required,
        Validators.min(1)
      ]
    ),

    maximumPosition: this.fb.control<number | null>(
      null,
      [
        Validators.required,
        Validators.min(1)
      ]
    ),

    mandatory: this.fb.nonNullable.control(true)

  });


  // ==========================================
  // 6. CONSTRUCTOR
  // ==========================================

  constructor() {

    this.formSubscriptions.add(

      this.preferenceForm.controls.groupId.valueChanges
        .subscribe(groupId => {

          this.updateSelectedGroupTeams(groupId);

          this.preferenceForm.patchValue({

            team1Id: '',
            team2Id: ''

          }, {
            emitEvent: false
          });

          this.formErrorMessage = '';

        })

    );

    this.formSubscriptions.add(

      this.preferenceForm.controls.team1Id.valueChanges
        .subscribe(team1Id => {

          if (
            team1Id ===
            this.preferenceForm.controls.team2Id.value
          ) {

            this.preferenceForm.controls.team2Id.setValue(
              '',
              { emitEvent: false }
            );

          }

        })

    );

    this.formSubscriptions.add(

      this.preferenceForm.controls.preferenceType.valueChanges
        .subscribe(() => {

          this.updatePositionValidators();

        })

    );

    this.formSubscriptions.add(

      this.preferenceForm.valueChanges
        .subscribe(() => {

          this.formErrorMessage = '';

          this.emitDirtyState();

        })

    );

  }


  // ==========================================
  // 7. COMPONENT LIFECYCLE
  // ==========================================

  ngOnChanges(changes: SimpleChanges): void {

    if (changes['schedule']) {

      const previous =
        changes['schedule'].previousValue as
          MatchScheduleResponse | undefined;

      const current = this.schedule;

      const contextChanged =

        !previous ||

        previous.id !== current?.id ||

        previous.groupConfigurationId !==
          current?.groupConfigurationId ||

        previous.groupConfigurationVersion !==
          current?.groupConfigurationVersion ||

        previous.status !== current?.status ||

        previous.totalMatches !== current?.totalMatches;

      if (contextChanged) {

        this.resetContext();

        if (this.isGroupBasedSchedule) {
          this.loadPreferences();
        }

      }

    }

  }

  ngOnDestroy(): void {

    this.destroyed = true;

    this.revision++;

    this.loadSubscription?.unsubscribe();

    this.mutationSubscription?.unsubscribe();

    this.formSubscriptions.unsubscribe();

  }


  // ==========================================
  // 8. COMPUTED COMPONENT STATE
  // ==========================================

  get isGroupBasedSchedule(): boolean {

    return this.schedule?.competitionFormat ===
      'GROUP_BASED_LEAGUE';

  }

  get busy(): boolean {

    return this.loading ||
      this.saving ||
      this.deleting;

  }

  get hasGeneratedFixtures(): boolean {

    return this.generatedFixtureCount > 0 ||
      (this.schedule?.totalMatches ?? 0) > 0;

  }

  get canEdit(): boolean {

    return (

      this.isGroupBasedSchedule &&

      this.schedule?.status === 'DRAFT' &&

      this.schedule?.leagueFormat === 'SINGLE_ROUND_ROBIN' &&

      this.fixturesVerified &&

      !this.hasGeneratedFixtures &&

      this.verified &&

      !this.busy &&

      !this.actionsBlocked

    );

  }

  get canSave(): boolean {

    return this.canEdit &&
      this.formVisible &&
      this.preferenceForm.valid;

  }

  get isEditing(): boolean {

    return this.editingPreferenceId !== null;

  }

  get isExactPosition(): boolean {

    return this.preferenceForm.controls.preferenceType.value ===
      'EXACT_MATCH_POSITION';

  }

  get dirty(): boolean {

    return this.formVisible &&
      this.preferenceForm.dirty;

  }

  get mandatoryPreferenceCount(): number {

    return this.preferences.filter(
      preference => preference.mandatory
    ).length;

  }

  get bestEffortPreferenceCount(): number {

    return this.preferences.filter(
      preference => !preference.mandatory
    ).length;

  }

  get availableTeam2Options(): TournamentGroupTeamResponse[] {

    const team1Id =
      this.preferenceForm.controls.team1Id.value;

    return this.selectedGroupTeams.filter(

      team => team.tournamentTeamId !== team1Id

    );

  }


  // ==========================================
  // 9. LOAD PREFERENCES AND GROUP CONFIGURATION
  // ==========================================

  loadPreferences(): void {

    if (
      this.destroyed ||
      this.busy ||
      this.dirty ||
      !this.isGroupBasedSchedule
    ) {
      return;
    }

    const scheduleId = this.schedule.id;

    const configurationId =
      this.schedule.groupConfigurationId;

    const expectedVersion =
      this.schedule.groupConfigurationVersion;

    if (
      !configurationId ||
      expectedVersion === null ||
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 0
    ) {

      this.errorMessage =
        'Invalid group configuration. Refresh the schedule.';

      this.setVerified(false);

      return;

    }

    const revision = ++this.revision;

    this.loadSubscription?.unsubscribe();

    this.loading = true;

    this.errorMessage = '';

    this.setVerified(false);

    this.emitBusyState();

    this.loadSubscription = forkJoin({

      configuration:
        this.groupService.getConfiguration(configurationId),

      allocation:
        this.groupService.getAllocation(configurationId),

      preferences:
        this.preferenceService.getPreferences(scheduleId)

    }).subscribe({

      next: result => {

        if (!this.isCurrent(revision, scheduleId)) {
          return;
        }

        try {

          this.validateGroupContext(
            result.configuration,
            result.allocation
          );

          const groups = [...result.allocation.groups]
            .sort((a, b) => a.displayOrder - b.displayOrder);

          const totalLeagueMatches =
            this.calculateTotalLeagueMatches(groups);

          this.validateSavedPreferences(
            result.preferences,
            groups,
            totalLeagueMatches
          );

          this.groups = groups;

          this.preferences = [...result.preferences];

          this.totalLeagueMatches = totalLeagueMatches;

          this.updatePositionValidators();

          this.setVerified(true);

        } catch (error) {

          this.errorMessage = this.extractErrorMessage(
            error,
            'Unable to verify fixture preferences.'
          );

          this.setVerified(false);

        }

        this.loading = false;

        this.emitBusyState();

      },

      error: error => {

        if (!this.isCurrent(revision, scheduleId)) {
          return;
        }

        this.loading = false;

        this.errorMessage = this.extractErrorMessage(
          error,
          'Unable to load fixture preferences.'
        );

        this.setVerified(false);

        this.emitBusyState();

      }

    });

  }


  // ==========================================
  // 10. GROUP CONFIGURATION VALIDATION
  // ==========================================

  private validateGroupContext(

    configuration: TournamentGroupConfigurationResponse,

    allocation: TournamentGroupAllocationResponse

  ): void {

    const configurationId =
      this.schedule.groupConfigurationId;

    const version =
      this.schedule.groupConfigurationVersion;

    if (

      !configuration ||

      !allocation ||

      configuration.id !== configurationId ||

      configuration.tournamentId !==
        this.schedule.tournamentId ||

      configuration.version !== version ||

      allocation.configurationId !== configurationId ||

      allocation.version !== version ||

      configuration.status !== 'LOCKED' ||

      allocation.status !== 'LOCKED' ||

      !Array.isArray(configuration.groups) ||

      !Array.isArray(allocation.groups) ||

      !Array.isArray(allocation.unallocatedTeams) ||

      allocation.unallocatedTeams.length !== 0 ||

      configuration.totalUnallocatedTeams !== 0 ||

      allocation.totalUnallocatedTeams !== 0 ||

      allocation.groups.length < 2 ||

      allocation.groups.length !== allocation.totalGroups ||

      configuration.totalGroups !== allocation.totalGroups

    ) {

      throw new Error(
        'Group configuration has changed or is not ready for scheduling.'
      );

    }

    const groupIds = new Set<string>();

    const teamIds = new Set<string>();

    for (const group of allocation.groups) {

      if (

        !group ||

        !group.id ||

        group.configurationId !== configurationId ||

        groupIds.has(group.id) ||

        !Array.isArray(group.teams) ||

        group.teams.length < 2 ||

        group.totalTeams !== group.teams.length

      ) {

        throw new Error(
          'Invalid group allocation received.'
        );

      }

      groupIds.add(group.id);

      for (const team of group.teams) {

        if (

          !team ||

          !team.tournamentTeamId ||

          team.configurationId !== configurationId ||

          team.groupId !== group.id ||

          team.status !== 'ACTIVE' ||

          teamIds.has(team.tournamentTeamId)

        ) {

          throw new Error(
            'Invalid or duplicate tournament team allocation.'
          );

        }

        teamIds.add(team.tournamentTeamId);

      }

    }

    if (

      teamIds.size !== allocation.totalAllocatedTeams ||

      teamIds.size !== allocation.totalEligibleTeams ||

      teamIds.size !== configuration.totalAllocatedTeams ||

      teamIds.size !== configuration.totalEligibleTeams

    ) {

      throw new Error(
        'Group allocation team counts are inconsistent.'
      );

    }

    const signature = (groups: TournamentGroupResponse[]) =>
      JSON.stringify(groups.map(group => [
        group.id,
        group.teams.map(team =>
          team.tournamentTeamId
        ).sort()
      ]).sort((a, b) =>
        String(a[0]).localeCompare(String(b[0]))
      ));

    if (
      signature(configuration.groups) !==
      signature(allocation.groups)
    ) {

      throw new Error(
        'Group configuration and allocation snapshots do not match.'
      );

    }

  }


  // ==========================================
  // 11. CALCULATE TOTAL LEAGUE MATCHES
  // ==========================================

  private calculateTotalLeagueMatches(
    groups: TournamentGroupResponse[]
  ): number {

    if (
      this.schedule.leagueFormat !== 'SINGLE_ROUND_ROBIN'
    ) {

      throw new Error(
        'Fixture preferences currently support group-based single round-robin schedules only.'
      );

    }

    const total = groups.reduce((sum, group) => {

      const teamCount = group.teams.length;

      return sum +
        (teamCount * (teamCount - 1)) / 2;

    }, 0);

    if (
      !Number.isSafeInteger(total) ||
      total < 1 ||
      total > 2147483647
    ) {

      throw new Error(
        'Invalid total league match count.'
      );

    }

    return total;

  }


  // ==========================================
  // 12. VALIDATE SAVED PREFERENCES
  // ==========================================

  private validateSavedPreferences(

    preferences: FixturePreferenceResponse[],

    groups: TournamentGroupResponse[],

    totalLeagueMatches: number

  ): void {

    for (const preference of preferences) {

      const group = groups.find(
        item => item.id === preference.groupId
      );

      if (

        !group ||

        preference.matchScheduleId !== this.schedule.id ||

        !group.teams.some(
          team => team.tournamentTeamId === preference.team1Id
        ) ||

        !group.teams.some(
          team => team.tournamentTeamId === preference.team2Id
        ) ||

        preference.minimumPosition < 1 ||

        preference.maximumPosition > totalLeagueMatches

      ) {

        throw new Error(
          'Saved fixture preference does not match the current group configuration.'
        );

      }

    }

  }


  // ==========================================
  // 13. OPEN ADD PREFERENCE FORM
  // ==========================================

  openAddForm(): void {

    if (
      !this.canEdit ||
      this.formVisible ||
      this.pendingDeletePreference
    ) {
      return;
    }

    this.resetForm();

    this.successMessage = '';

    this.formVisible = true;

    this.emitDirtyState();

  }


  // ==========================================
  // 14. OPEN EDIT PREFERENCE FORM
  // ==========================================

  openEditForm(
    preference: FixturePreferenceResponse
  ): void {

    if (
      !this.canEdit ||
      this.formVisible ||
      this.pendingDeletePreference ||
      !this.preferences.some(item => item.id === preference.id)
    ) {
      return;
    }

    this.resetForm();

    this.successMessage = '';

    this.editingPreferenceId = preference.id;

    this.updateSelectedGroupTeams(
      preference.groupId
    );

    this.preferenceForm.patchValue({

      groupId: preference.groupId,

      team1Id: preference.team1Id,

      team2Id: preference.team2Id,

      preferenceType: preference.preferenceType,

      minimumPosition: preference.minimumPosition,

      maximumPosition: preference.maximumPosition,

      mandatory: preference.mandatory

    }, {
      emitEvent: false
    });

    this.updatePositionValidators();

    this.preferenceForm.markAsPristine();

    this.formVisible = true;

    this.emitDirtyState();

  }


  // ==========================================
  // 15. UPDATE SELECTED GROUP TEAMS
  // ==========================================

  private updateSelectedGroupTeams(
    groupId: string
  ): void {

    const group = this.groups.find(
      item => item.id === groupId
    );

    this.selectedGroupTeams = group

      ? [...group.teams].sort(
          (a, b) => a.displayOrder - b.displayOrder
        )

      : [];

  }


  // ==========================================
  // 16. POSITION FIELD VALIDATORS
  // ==========================================

  private updatePositionValidators(): void {

    const minimum =
      this.preferenceForm.controls.minimumPosition;

    const maximum =
      this.preferenceForm.controls.maximumPosition;

    const validators = [

      Validators.required,

      Validators.min(1),

      Validators.max(this.totalLeagueMatches),

      Validators.pattern(/^[1-9]\d*$/)

    ];

    minimum.setValidators(validators);

    if (this.isExactPosition) {

      maximum.clearValidators();

    } else {

      maximum.setValidators(validators);

    }

    minimum.updateValueAndValidity({
      emitEvent: false
    });

    maximum.updateValueAndValidity({
      emitEvent: false
    });

  }


  // ==========================================
  // 17. BUILD AND VALIDATE REQUEST
  // ==========================================

  private buildRequest(): FixturePreferenceRequest {

    const value = this.preferenceForm.getRawValue();

    const group = this.groups.find(
      item => item.id === value.groupId
    );

    if (!group) {

      throw new Error('Please select a valid group.');

    }

    if (
      !value.team1Id ||
      !value.team2Id ||
      value.team1Id === value.team2Id
    ) {

      throw new Error(
        'Please select two different teams.'
      );

    }

    const teamIds = new Set(
      group.teams.map(team => team.tournamentTeamId)
    );

    if (
      !teamIds.has(value.team1Id) ||
      !teamIds.has(value.team2Id)
    ) {

      throw new Error(
        'Both teams must belong to the selected group.'
      );

    }

    const minimum = value.minimumPosition;

    const maximum = this.isExactPosition

      ? minimum

      : value.maximumPosition;

    if (

      minimum === null ||

      maximum === null ||

      !Number.isSafeInteger(minimum) ||

      !Number.isSafeInteger(maximum) ||

      minimum < 1 ||

      maximum < minimum ||

      maximum > this.totalLeagueMatches

    ) {

      throw new Error(
        `Match positions must be valid integers between 1 and ${this.totalLeagueMatches}.`
      );

    }

    const pair = this.pairKey(
      value.team1Id,
      value.team2Id
    );

    const duplicate = this.preferences.some(

      preference =>

        preference.id !== this.editingPreferenceId &&

        this.pairKey(
          preference.team1Id,
          preference.team2Id
        ) === pair

    );

    if (duplicate) {

      throw new Error(
        'A fixture preference already exists for these two teams.'
      );

    }

    const request: FixturePreferenceRequest = {

      team1Id: value.team1Id,

      team2Id: value.team2Id,

      preferenceType: value.preferenceType,

      minimumPosition: minimum,

      maximumPosition: maximum,

      mandatory: value.mandatory

    };

    this.validateMandatoryPositions(request);

    return request;

  }


  // ==========================================
  // 18. MANDATORY POSITION CONFLICT VALIDATION
  // ==========================================

  private validateMandatoryPositions(
    request: FixturePreferenceRequest
  ): void {

    const intervals = this.preferences

      .filter(preference =>

        preference.mandatory &&

        preference.id !== this.editingPreferenceId

      )

      .map(preference => ({

        minimum: preference.minimumPosition,

        maximum: preference.maximumPosition

      }));

    if (request.mandatory) {

      intervals.push({

        minimum: request.minimumPosition,

        maximum:
          request.maximumPosition ??
          request.minimumPosition

      });

    }

    intervals.sort(

      (a, b) =>
        a.maximum - b.maximum ||
        a.minimum - b.minimum

    );

    const reservedPositions = new Set<number>();

    for (const interval of intervals) {

      let position = interval.minimum;

      while (
        position <= interval.maximum &&
        reservedPositions.has(position)
      ) {
        position++;
      }

      if (position > interval.maximum) {

        throw new Error(
          'Mandatory preferences conflict. Select a different position or expand the match position range.'
        );

      }

      reservedPositions.add(position);

    }

  }


  // ==========================================
  // 19. SAVE FIXTURE PREFERENCE
  // ==========================================

  savePreference(): void {

    if (!this.canEdit || !this.formVisible) {
      return;
    }

    this.preferenceForm.markAllAsTouched();

    if (this.preferenceForm.invalid) {

      this.formErrorMessage =
        'Please complete all required preference fields.';

      return;

    }

    let request: FixturePreferenceRequest;

    try {

      request = this.buildRequest();

    } catch (error) {

      this.formErrorMessage =
        this.extractErrorMessage(
          error,
          'Invalid fixture preference.'
        );

      return;

    }

    const scheduleId = this.schedule.id;

    const preferenceId = this.editingPreferenceId;

    const revision = this.revision;

    this.saving = true;

    this.formErrorMessage = '';

    this.errorMessage = '';

    this.successMessage = '';

    this.emitBusyState();

    const operation = preferenceId

      ? this.preferenceService.updatePreference(
          scheduleId,
          preferenceId,
          request
        )

      : this.preferenceService.createPreference(
          scheduleId,
          request
        );

    this.mutationSubscription = operation.subscribe({

      next: () => {

        if (!this.isCurrent(revision, scheduleId)) {
          return;
        }

        this.saving = false;

        this.resetForm();

        this.successMessage = preferenceId

          ? 'Fixture preference updated successfully.'

          : 'Fixture preference added successfully.';

        this.refreshAfterMutation();

      },

      error: error => {

        if (!this.isCurrent(revision, scheduleId)) {
          return;
        }

        this.saving = false;

        this.handleMutationError(
          error,
          'Unable to save fixture preference.'
        );

        this.emitBusyState();

      }

    });

  }


  // ==========================================
  // 20. DELETE CONFIRMATION
  // ==========================================

  openDeleteConfirmation(
    preference: FixturePreferenceResponse
  ): void {

    if (

      !this.canEdit ||

      this.formVisible ||

      !this.preferences.some(
        item => item.id === preference.id
      )

    ) {
      return;
    }

    this.pendingDeletePreference = preference;

    this.successMessage = '';

    this.errorMessage = '';

  }

  cancelDeleteConfirmation(): void {

    if (this.deleting) {
      return;
    }

    this.pendingDeletePreference = null;

  }


  // ==========================================
  // 21. DELETE FIXTURE PREFERENCE
  // ==========================================

  confirmDeletePreference(): void {

    const preference =
      this.pendingDeletePreference;

    if (
      !this.canEdit ||
      !preference ||
      this.formVisible
    ) {
      return;
    }

    const scheduleId = this.schedule.id;

    const revision = this.revision;

    this.deleting = true;

    this.errorMessage = '';

    this.successMessage = '';

    this.emitBusyState();

    this.mutationSubscription =
      this.preferenceService.deletePreference(

        scheduleId,

        preference.id

      ).subscribe({

        next: () => {

          if (!this.isCurrent(revision, scheduleId)) {
            return;
          }

          this.deleting = false;

          this.pendingDeletePreference = null;

          this.successMessage =
            'Fixture preference deleted successfully.';

          this.refreshAfterMutation();

        },

        error: error => {

          if (!this.isCurrent(revision, scheduleId)) {
            return;
          }

          this.deleting = false;

          this.pendingDeletePreference = null;

          this.handleMutationError(
            error,
            'Unable to delete fixture preference.'
          );

          this.emitBusyState();

        }

      });

  }


  // ==========================================
  // 22. REFRESH AFTER MUTATION
  // ==========================================

  private refreshAfterMutation(): void {

    this.setVerified(false);

    this.loadPreferences();

    this.emitBusyState();

    this.preferencesChanged.emit();

  }


  // ==========================================
  // 23. MUTATION ERROR HANDLING
  // ==========================================

  private handleMutationError(
    error: unknown,
    fallback: string
  ): void {

    const message =
      this.extractErrorMessage(error, fallback);

    const status =
      (error as { status?: number } | null)?.status;

    // A validation rejection can be corrected.
    if (status === 400 || status === 422) {

      if (this.formVisible) {

        this.formErrorMessage = message;

      } else {

        this.errorMessage = message;

      }

      return;

    }

    // Conflicts, network errors and unexpected responses
    // require refreshing the server state before retrying.

    this.setVerified(false);

    this.errorMessage =
      `${message} Refresh preferences before retrying.`;

    if (this.formVisible) {

      this.formErrorMessage =
        'Cancel this form and refresh preferences to verify the saved state.';

    }

  }


  // ==========================================
  // 24. CANCEL AND RESET FORM
  // ==========================================

  cancelForm(): void {

    if (this.saving) {
      return;
    }

    if (

      this.dirty &&

      !window.confirm(
        'Discard unsaved fixture preference changes?'
      )

    ) {
      return;
    }

    this.resetForm();

  }

  private resetForm(): void {

    this.formVisible = false;

    this.editingPreferenceId = null;

    this.selectedGroupTeams = [];

    this.formErrorMessage = '';

    this.preferenceForm.reset({

      groupId: '',

      team1Id: '',

      team2Id: '',

      preferenceType: 'MATCH_POSITION_RANGE',

      minimumPosition: null,

      maximumPosition: null,

      mandatory: true

    }, {
      emitEvent: false
    });

    this.updatePositionValidators();

    this.preferenceForm.markAsPristine();

    this.preferenceForm.markAsUntouched();

    this.emitDirtyState();

  }


  // ==========================================
  // 25. RESET SCHEDULE CONTEXT
  // ==========================================

  private resetContext(): void {

    this.revision++;

    this.loadSubscription?.unsubscribe();

    this.mutationSubscription?.unsubscribe();

    this.groups = [];

    this.preferences = [];

    this.totalLeagueMatches = 0;

    this.loading = false;

    this.saving = false;

    this.deleting = false;

    this.pendingDeletePreference = null;

    this.errorMessage = '';

    this.successMessage = '';

    this.resetForm();

    this.setVerified(false);

    this.emitBusyState();

  }


  // ==========================================
  // 26. DISPLAY HELPERS
  // ==========================================

  getPreferenceTypeLabel(
    preference: FixturePreferenceResponse
  ): string {

    return preference.preferenceType ===
      'EXACT_MATCH_POSITION'

      ? 'Exact Match Position'

      : 'Match Position Range';

  }

  getPositionLabel(
    preference: FixturePreferenceResponse
  ): string {

    return preference.minimumPosition ===
      preference.maximumPosition

      ? `Match ${preference.minimumPosition}`

      : `Matches ${preference.minimumPosition} – ${preference.maximumPosition}`;

  }

  getPriorityLabel(
    preference: FixturePreferenceResponse
  ): string {

    return preference.mandatory

      ? 'Mandatory'

      : 'Best Effort';

  }


  // ==========================================
  // 27. TEAM PAIR KEY
  // ==========================================

  private pairKey(
    team1Id: string,
    team2Id: string
  ): string {

    return JSON.stringify(
      [team1Id, team2Id].sort()
    );

  }


  // ==========================================
  // 28. REQUEST CONTEXT PROTECTION
  // ==========================================

  private isCurrent(
    revision: number,
    scheduleId: string
  ): boolean {

    return !this.destroyed &&

      this.revision === revision &&

      this.schedule?.id === scheduleId;

  }


  // ==========================================
  // 29. PARENT STATE NOTIFICATIONS
  // ==========================================

  private emitDirtyState(): void {

    if (!this.destroyed) {

      this.dirtyStateChanged.emit(this.dirty);

    }

  }

  private emitBusyState(): void {

    if (!this.destroyed) {

      this.busyStateChanged.emit(this.busy);

    }

  }

  private setVerified(verified: boolean): void {

    this.verified = verified;

    if (!this.destroyed) {

      this.verificationChanged.emit(verified);

    }

  }


  // ==========================================
  // 30. ERROR MESSAGE EXTRACTION
  // ==========================================

  private extractErrorMessage(
    error: unknown,
    fallback: string
  ): string {

    const response = error as {

      error?: {
        message?: unknown;
      };

      message?: unknown;

    } | null;

    if (

      typeof response?.error?.message === 'string' &&

      response.error.message.trim()

    ) {

      return response.error.message;

    }

    if (

      typeof response?.message === 'string' &&

      response.message.trim()

    ) {

      return response.message;

    }

    return fallback;

  }

}
