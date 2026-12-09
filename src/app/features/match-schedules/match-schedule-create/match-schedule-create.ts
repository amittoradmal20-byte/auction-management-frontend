import {
  Component,
  OnInit,
  DestroyRef,
  inject
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, distinctUntilChanged, map, of, startWith, switchMap, Subject, defer, throwIfEmpty } from 'rxjs';
import { TournamentTeamService } from '../../../core/services/tournament-team';
import { TournamentTeamResponse } from '../../../core/models/tournament-team/tournament-team.model';

import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatchScheduleService } from '../../../core/services/match-schedule';

import { CommonModule } from '@angular/common';

import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms';

import { RouterLink } from '@angular/router';

import { MatchSchedulePreview } from '../match-schedule-preview/match-schedule-preview';

import { TournamentService } from '../../../core/services/tournament';

import { Tournament } from '../../../core/models/tournament/tournament.model';

import {
  DayOfWeek,
  SchedulingType,
  LeagueFormat,
  PlayoffFormat,
  MatchStage
} from '../../../core/models/match-schedule/match-schedule.model';

import { MatchSchedulePreviewResponse } from '../../../core/models/match-schedule/match-schedule-preview.model';

import { MatchScheduleCreateRequest } from '../../../core/models/match-schedule/match-schedule-create-request.model';

import { TournamentGroupService } from '../../../core/services/tournament-group';
import type { TournamentGroupConfigurationResponse } from '../../../core/models/tournament-group.model';
import type {
  CompetitionFormat,
  QualificationMethod,
  KnockoutMappingMethod,
  KnockoutMappingTiming,
  KnockoutRestStage,
  MatchScheduleKnockoutConfigRequest,
  MatchScheduleStageRestConfigRequest
} from '../../../core/models/match-schedule/match-schedule-configuration.model';


// =====================================
// 1. DATE RANGE VALIDATOR
// =====================================

export const scheduleDateRangeValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {

  const startDate = control.get('startDate')?.value;
  const endDate = control.get('endDate')?.value;

  if (!startDate || !endDate) {
    return null;
  }

  return endDate < startDate
    ? { invalidDateRange: true }
    : null;
};




// =====================================
// 2. DAILY TIME RANGE VALIDATOR
// =====================================

export const scheduleTimeRangeValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {

  const startTime = control.get('dailyStartTime')?.value;
  const endTime = control.get('dailyEndTime')?.value;

  if (!startTime || !endTime) {
    return null;
  }

  return endTime <= startTime
    ? { invalidTimeRange: true }
    : null;
};


// =====================================
// LEAGUE CONFIGURATION VALIDATOR
// =====================================

export const leagueConfigurationValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {

  const leagueFormat = control.get('leagueFormat')?.value;
  const opponentsToSkip = control.get('opponentsToSkip')?.value;

  if (
    opponentsToSkip === null ||
    opponentsToSkip === undefined ||
    !Number.isInteger(opponentsToSkip) ||
    opponentsToSkip < 0
  ) {
    return { invalidOpponentsToSkip: true };
  }

  if (leagueFormat === 'PARTIAL_ROUND_ROBIN') {
    return opponentsToSkip < 1
      ? { partialRoundRobinSkipRequired: true }
      : null;
  }

  return opponentsToSkip !== 0
    ? { opponentsToSkipNotAllowed: true }
    : null;
};

// =====================================
// OPTIONAL INTEGER VALIDATORS
// =====================================

const optionalSafeIntegerValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {
  const value = control.value;
  return value == null || Number.isSafeInteger(value)
    ? null : { invalidSafeInteger: true };
};

const optionalJavaIntegerValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  return value == null || (Number.isSafeInteger(value) && value >= 0 && value <= 2147483647)
    ? null : { invalidInteger: true };
};

type StageRestFormGroup = FormGroup<{
  matchStage: FormControl<KnockoutRestStage>;
  minimumRestMinutes: FormControl<number | null>;
}>;

// =====================================
// 3. COMPONENT
// =====================================

@Component({
  selector: 'app-match-schedule-create',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MatchSchedulePreview
  ],
  templateUrl: './match-schedule-create.html',
  styleUrl: './match-schedule-create.scss'
})
export class MatchScheduleCreate implements OnInit {

  private readonly fb = inject(FormBuilder);

  private readonly tournamentService =
    inject(TournamentService);


  // =====================================
  // 4. COMPONENT STATE
  // =====================================

  private readonly tournamentTeamService = inject(TournamentTeamService);
  private readonly destroyRef = inject(DestroyRef);

  activeTournamentTeams: TournamentTeamResponse[] = [];
  loadingTournamentTeams = false;
  tournamentTeamsLoaded = false;
  tournamentTeamsError = '';

  tournaments: Tournament[] = [];

  loadingTournaments = false;

  errorMessage = '';

  schedulingErrorMessage = '';

  validationSuccessMessage = '';

  // Dates managed separately from the form
  selectedDates: string[] = [];

  excludedDates: string[] = [];

  selectedDateInput = '';

  excludedDateInput = '';

  allowedDaysOfWeek: DayOfWeek[] = [];

  private readonly matchScheduleService =
  inject(MatchScheduleService);

private readonly router = inject(Router);

saving = false;
  creationOutcomeUncertain = false;

  previewLoading = false;
  previewResponse: MatchSchedulePreviewResponse | null = null;
  previewErrorMessage = '';
  private previewRevision = 0;
  private verifiedRequestKey: string | null = null;

  // Group-based scheduling state.
  // Protected visibility allows subsequent component logic to reuse the service.
  protected readonly tournamentGroupService = inject(TournamentGroupService);

  groupConfigurations: TournamentGroupConfigurationResponse[] = [];
  selectedGroupConfiguration: TournamentGroupConfigurationResponse | null = null;
  loadingGroupConfigurations = false;
  loadingGroupConfigurationDetails = false;
  groupConfigurationsError = '';
  groupConfigurationDetailsError = '';
  private readonly groupConfigurationsRefresh$ = new Subject<void>();
  private readonly groupConfigurationDetailsRefresh$ = new Subject<void>();

  readonly competitionFormats: ReadonlyArray<{ value: CompetitionFormat; label: string }> = [
    { value: 'STANDARD_LEAGUE', label: 'Standard League' },
    { value: 'GROUP_BASED_LEAGUE', label: 'Group-Based League' }
  ];

  readonly groupPlayoffFormats: ReadonlyArray<{ value: PlayoffFormat; label: string }> = [
    { value: 'NONE', label: 'No Playoffs' },
    { value: 'SINGLE_ELIMINATION', label: 'Single Elimination' }
  ];

  readonly supportedQualifyingTeamCounts = [2, 4, 8, 16, 32] as const;

  readonly knockoutMappingMethods: ReadonlyArray<{ value: KnockoutMappingMethod; label: string }> = [
    { value: 'MANUAL', label: 'Manual Mapping' },
    { value: 'RANDOM', label: 'Random Mapping' }
  ];

  readonly knockoutMappingTimings: ReadonlyArray<{ value: KnockoutMappingTiming; label: string }> = [
    { value: 'BEFORE_LEAGUE', label: 'Before League' },
    { value: 'AFTER_LEAGUE', label: 'After League' }
  ];

  readonly knockoutRestStages: ReadonlyArray<{ value: KnockoutRestStage; label: string }> = [
    { value: 'ROUND_OF_32', label: 'Round of 32' },
    { value: 'ROUND_OF_16', label: 'Round of 16' },
    { value: 'QUARTERFINAL', label: 'Quarterfinal' },
    { value: 'SEMIFINAL', label: 'Semifinal' },
    { value: 'QUALIFIER_1', label: 'Qualifier 1' },
    { value: 'ELIMINATOR', label: 'Eliminator' },
    { value: 'QUALIFIER_2', label: 'Qualifier 2' },
    { value: 'FINAL', label: 'Final' }
  ];


  // =====================================
  // 5. AVAILABLE WEEKDAYS
  // =====================================

  readonly weekdays: {
    value: DayOfWeek;
    label: string;
  }[] = [

    { value: 'MONDAY', label: 'Monday' },
    { value: 'TUESDAY', label: 'Tuesday' },
    { value: 'WEDNESDAY', label: 'Wednesday' },
    { value: 'THURSDAY', label: 'Thursday' },
    { value: 'FRIDAY', label: 'Friday' },
    { value: 'SATURDAY', label: 'Saturday' },
    { value: 'SUNDAY', label: 'Sunday' }

  ];


  // =====================================
  // 6. REACTIVE FORM
  // =====================================

  readonly playoffFormats: ReadonlyArray<{
    value: PlayoffFormat;
    label: string;
    qualifyingTeamCount: number;
    playoffMatchCount: number;
  }> = [
    { value: 'NONE', label: 'No Playoffs', qualifyingTeamCount: 0, playoffMatchCount: 0 },
    { value: 'TOP_2_FINAL', label: 'Top 2 — Direct Final', qualifyingTeamCount: 2, playoffMatchCount: 1 },
    { value: 'TOP_3_PLAYOFF', label: 'Top 3 — Playoff', qualifyingTeamCount: 3, playoffMatchCount: 2 },
    { value: 'TOP_4_SEMIFINAL', label: 'Top 4 — Semifinals', qualifyingTeamCount: 4, playoffMatchCount: 3 },
    { value: 'TOP_4_PLAYOFF', label: 'Top 4 — IPL Style', qualifyingTeamCount: 4, playoffMatchCount: 4 }
  ];

  scheduleForm = this.fb.group({

    tournamentId: [
      '',
      Validators.required
    ],

    name: [
      '',
      [
        Validators.required,
        Validators.maxLength(150),
        Validators.pattern(/.*\S.*/)
      ]
    ],

    schedulingType: [
      'DAILY',
      Validators.required
    ],

    leagueFormat: [
      'SINGLE_ROUND_ROBIN',
      Validators.required
    ],

    opponentsToSkip: [
      0,
      [
        Validators.required,
        Validators.min(0), optionalJavaIntegerValidator
      ]
    ],

    playoffFormat: this.fb.nonNullable.control<PlayoffFormat>(
      'NONE',
      Validators.required
    ),

    qualifyingTeamCount: [
      0,
      [
        Validators.required,
        Validators.min(0), optionalJavaIntegerValidator
      ]
    ],

    startDate: [
      '',
      Validators.required
    ],

    endDate: [
      '',
      Validators.required
    ],

    dailyStartTime: [
      '07:00',
      Validators.required
    ],

    dailyEndTime: [
      '18:00',
      Validators.required
    ],

    matchDurationMinutes: [
      60,
      [
        Validators.required,
        Validators.min(1), optionalJavaIntegerValidator
      ]
    ],

    breakBetweenMatchesMinutes: [
      5,
      [
        Validators.required,
        Validators.min(0), optionalJavaIntegerValidator
      ]
    ],

    minimumRestMinutes: [
      60,
      [
        Validators.required,
        Validators.min(0), optionalJavaIntegerValidator
      ]
    ],

    minimumMatchesBetweenAppearances: [
      1,
      [
        Validators.required,
        Validators.min(1), optionalJavaIntegerValidator
      ]
    ],

    maxMatchesPerTeamPerDay: [
      3,
      [
        Validators.required,
        Validators.min(1), optionalJavaIntegerValidator
      ]
    ],

    numberOfGrounds: [
      1,
      [
        Validators.required,
        Validators.min(1), optionalJavaIntegerValidator,
        Validators.max(20)
      ]
    ],

    randomSeed: [null as number | null, optionalSafeIntegerValidator],

    // Competition and group configuration
    competitionFormat: this.fb.nonNullable.control<CompetitionFormat>(
      'STANDARD_LEAGUE', Validators.required
    ),
    groupConfigurationId: this.fb.control<string | null>(null),
    groupConfigurationVersion: this.fb.control<number | null>(null, [
      Validators.min(0), optionalSafeIntegerValidator
    ]),

    // Qualification configuration
    qualificationMethod: this.fb.control<QualificationMethod | null>(null),
    qualifiersPerGroup: this.fb.control<number | null>(null, [
      Validators.min(1), optionalJavaIntegerValidator
    ]),

    // Knockout mapping configuration
    knockoutMappingMethod: this.fb.nonNullable.control<KnockoutMappingMethod>(
      'MANUAL', Validators.required
    ),
    knockoutMappingTiming: this.fb.nonNullable.control<KnockoutMappingTiming>(
      'BEFORE_LEAGUE', Validators.required
    ),
    avoidSameGroupInFirstRound: this.fb.nonNullable.control(true),

    // Stage-specific rest configuration
    stageSpecificRestEnabled: this.fb.nonNullable.control(false),
    leagueToKnockoutGapMinutes: this.fb.control<number | null>(null, [
      Validators.min(0), optionalJavaIntegerValidator
    ]),
    stageRestConfigs: this.fb.array<StageRestFormGroup>([])

  }, {
    validators: [
      scheduleDateRangeValidator,
      scheduleTimeRangeValidator,
      leagueConfigurationValidator
    ]
  });


  // =====================================
  // 7. INITIALIZATION
  // =====================================

  ngOnInit(): void {

    this.scheduleForm.valueChanges.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.invalidatePreview());

    this.f.competitionFormat.valueChanges.pipe(
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.onCompetitionFormatChange());

    this.f.stageSpecificRestEnabled.valueChanges.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.syncStageRestConfiguration());

    this.initializeGroupConfigurationLoading();
    this.f.qualifiersPerGroup.valueChanges.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.syncGroupQualification());

    this.loadTournaments();
    this.f.tournamentId.valueChanges.pipe(
      startWith(this.f.tournamentId.value),
      distinctUntilChanged(),
      switchMap(tournamentId => {
        this.activeTournamentTeams = [];
        this.tournamentTeamsLoaded = false;
        this.tournamentTeamsError = '';
        this.loadingTournamentTeams = !!tournamentId;
        this.syncOpponentSkip();
        if (!tournamentId) {
          return of({ teams: [] as TournamentTeamResponse[], loaded: false, error: '' });
        }
        return this.tournamentTeamService.getTeamsByTournament(tournamentId).pipe(
          map(teams => {
            if (!Array.isArray(teams) || teams.some(team => !team || team.tournamentId !== tournamentId ||
                typeof team.id !== 'string' || !team.id.trim()) || new Set(teams.map(team => team.id)).size !== teams.length) {
              throw new Error('Invalid tournament roster');
            }
            return { teams, loaded: true, error: '' };
          }),
          throwIfEmpty(() => new Error('Empty tournament roster response')),
          catchError(() => of({ teams: [] as TournamentTeamResponse[], loaded: false,
            error: 'Unable to load tournament teams. Please reselect the tournament.' }))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.activeTournamentTeams = result.teams.filter(team => team.status === 'ACTIVE');
      this.tournamentTeamsLoaded = result.loaded;
      this.tournamentTeamsError = result.error;
      this.loadingTournamentTeams = false;
      this.syncOpponentSkip();
      if (!this.loadingGroupConfigurationDetails) this.syncGroupQualification();
    });

    this.f.leagueFormat.valueChanges.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.onLeagueFormatChange());

    this.f.playoffFormat.valueChanges.pipe(
      startWith(this.f.playoffFormat.value),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.onPlayoffFormatChange());

  }


  get f() {
    return this.scheduleForm.controls;
  }


  get schedulingType(): SchedulingType {

    return this.f.schedulingType.value as SchedulingType;

  }


  get leagueFormat(): LeagueFormat {
    return this.f.leagueFormat.value as LeagueFormat;
  }

  get competitionFormat(): CompetitionFormat {
    return this.f.competitionFormat.value;
  }

  get isGroupBasedLeague(): boolean {
    return this.competitionFormat === 'GROUP_BASED_LEAGUE';
  }

  get availableLeagueFormats(): ReadonlyArray<{ value: LeagueFormat; label: string }> {
    const formats: { value: LeagueFormat; label: string }[] = [
      { value: 'SINGLE_ROUND_ROBIN', label: 'Single Round Robin' },
      { value: 'DOUBLE_ROUND_ROBIN', label: 'Double Round Robin' },
      { value: 'PARTIAL_ROUND_ROBIN', label: 'Partial Round Robin' }
    ];
    return this.isGroupBasedLeague ? formats.slice(0, 1) : formats;
  }

  get availablePlayoffFormats(): ReadonlyArray<{ value: PlayoffFormat; label: string }> {
    return this.isGroupBasedLeague ? this.groupPlayoffFormats : this.playoffFormats;
  }

  get isPartialRoundRobin(): boolean {
    return !this.isGroupBasedLeague && this.leagueFormat === 'PARTIAL_ROUND_ROBIN';
  }

  get opponentsToSkip(): number {
    return this.f.opponentsToSkip.value ?? 0;
  }

  get activeTeamCount(): number {
    return this.activeTournamentTeams.length;
  }

  get validSkipOptions(): number[] {
    const n = this.activeTeamCount;
    return Array.from({ length: Math.max(0, n - 2) }, (_, i) => i + 1)
      .filter(skip => n * (n - 1 - skip) % 2 === 0);
  }

  get matchesPerTeam(): number | null {
    if (this.isGroupBasedLeague) {
      const sizes = this.groupTeamCounts;
      return sizes.length && sizes.every(size => size === sizes[0])
        ? sizes[0] - 1 : null;
    }
    if (!this.tournamentTeamsLoaded || this.activeTeamCount < 2) return null;
    const n = this.activeTeamCount;
    if (this.isPartialRoundRobin) {
      return this.validSkipOptions.includes(this.opponentsToSkip)
        ? n - 1 - this.opponentsToSkip : null;
    }
    return this.leagueFormat === 'DOUBLE_ROUND_ROBIN' ? 2 * (n - 1) : n - 1;
  }

  get totalLeagueMatches(): number | null {
    if (this.isGroupBasedLeague) {
      return this.groupTeamCounts.length
        ? this.groupTeamCounts.reduce((sum, n) => sum + n * (n - 1) / 2, 0)
        : null;
    }
    const matches = this.matchesPerTeam;
    return matches === null ? null : this.activeTeamCount * matches / 2;
  }

  get playoffFormat(): PlayoffFormat {
    return this.f.playoffFormat.value;
  }

  get selectedPlayoffFormat() {
    if (this.isGroupBasedLeague) {
      const option = this.groupPlayoffFormats.find(item => item.value === this.playoffFormat);
      return option ? { ...option, qualifyingTeamCount: this.groupQualifyingTeamCount,
        playoffMatchCount: Math.max(0, this.groupQualifyingTeamCount - 1) } : undefined;
    }
    return this.playoffFormats.find(option => option.value === this.playoffFormat);
  }

  get qualifyingTeamCount(): number {
    return this.selectedPlayoffFormat?.qualifyingTeamCount ?? 0;
  }

  get totalPlayoffMatches(): number {
    return this.selectedPlayoffFormat?.playoffMatchCount ?? 0;
  }

  get totalMatches(): number | null {
    const league = this.totalLeagueMatches;
    return league === null || (this.isKnockoutMappingRequired && this.groupQualificationError)
      ? null : league + this.totalPlayoffMatches;
  }

  get playoffConfigurationError(): string {
    if (!this.availablePlayoffFormats.some(option => option.value === this.playoffFormat)) {
      return 'Please select a valid playoff format.';
    }
    if (this.playoffFormat === 'NONE') return '';
    if (this.isGroupBasedLeague) {
      return this.groupQualificationError || this.knockoutConfigurationError;
    }
    if (!this.tournamentTeamsLoaded || this.loadingTournamentTeams) {
      return this.tournamentTeamsError || 'Select a tournament and wait for its teams to load.';
    }
    if (this.activeTeamCount < this.qualifyingTeamCount) {
      return `This playoff format requires at least ${this.qualifyingTeamCount} active teams.`;
    }
    return '';
  }

  onPlayoffFormatChange(): void {
    this.errorMessage = '';
    this.validationSuccessMessage = '';
    this.syncGroupQualification();
    this.syncKnockoutConfiguration();
    this.f.qualifyingTeamCount.setValue(this.qualifyingTeamCount, { emitEvent: false });
  }

  get playoffPreview(): {
    matchNumber: number;
    matchStage: MatchStage;
    stageLabel: string;
    homeTeamSource: string;
    awayTeamSource: string;
  }[] {
    const league = this.totalLeagueMatches;
    if (league === null || this.playoffConfigurationError) return [];
    const first = league + 1;
    const fixture = (offset: number, matchStage: MatchStage, stageLabel: string,
      homeTeamSource: string, awayTeamSource: string) => ({
        matchNumber: first + offset, matchStage, stageLabel, homeTeamSource, awayTeamSource
      });
    const winner = (offset: number) => `Winner Match ${first + offset}`;
    const loser = (offset: number) => `Loser Match ${first + offset}`;
    switch (this.playoffFormat) {
      case 'TOP_2_FINAL':
        return [fixture(0, 'FINAL', 'Grand Final', 'Rank 1', 'Rank 2')];
      case 'TOP_3_PLAYOFF':
        return [
          fixture(0, 'SEMIFINAL', 'Semifinal', 'Rank 2', 'Rank 3'),
          fixture(1, 'FINAL', 'Grand Final', 'Rank 1', winner(0))
        ];
      case 'TOP_4_SEMIFINAL':
        return [
          fixture(0, 'SEMIFINAL_1', 'Semifinal 1', 'Rank 1', 'Rank 4'),
          fixture(1, 'SEMIFINAL_2', 'Semifinal 2', 'Rank 2', 'Rank 3'),
          fixture(2, 'FINAL', 'Grand Final', winner(0), winner(1))
        ];
      case 'TOP_4_PLAYOFF':
        return [
          fixture(0, 'QUALIFIER_1', 'Qualifier 1', 'Rank 1', 'Rank 2'),
          fixture(1, 'ELIMINATOR', 'Eliminator', 'Rank 3', 'Rank 4'),
          fixture(2, 'QUALIFIER_2', 'Qualifier 2', loser(0), winner(1)),
          fixture(3, 'FINAL', 'Grand Final', winner(0), winner(2))
        ];
      default:
        return [];
    }
  }

  private syncOpponentSkip(): void {
    const options = this.validSkipOptions;
    const value = !this.isPartialRoundRobin ? 0
      : options.includes(this.opponentsToSkip) ? this.opponentsToSkip : (options[0] ?? 0);
    this.f.opponentsToSkip.setValue(value, { emitEvent: false });
  }

  // =====================================
  // 8. LOAD TOURNAMENTS
  // =====================================

  loadTournaments(): void {

    this.loadingTournaments = true;
    this.errorMessage = '';

    this.tournamentService
      .getAllTournaments()
      .subscribe({

        next: (response) => {

          this.tournaments = response;

          this.loadingTournaments = false;

        },

        error: (error) => {

          console.error(
            'Unable to load tournaments:',
            error
          );

          this.errorMessage =
            'Unable to load tournaments. Please try again.';

          this.loadingTournaments = false;

        }

      });

  }


  // =====================================
  // 9. SCHEDULING TYPE CHANGE
  // =====================================

  onSchedulingTypeChange(): void {
    this.invalidatePreview();

    this.allowedDaysOfWeek = [];

    this.selectedDates = [];

    this.excludedDates = [];

    this.selectedDateInput = '';

    this.excludedDateInput = '';

    this.schedulingErrorMessage = '';

    this.validationSuccessMessage = '';

  }


  // =====================================
  // LEAGUE FORMAT CHANGE
  // =====================================

  onLeagueFormatChange(): void {

    this.errorMessage = '';
    this.validationSuccessMessage = '';

    if (this.isGroupBasedLeague) {
      this.f.leagueFormat.setValue('SINGLE_ROUND_ROBIN', { emitEvent: false });
    }
    this.syncOpponentSkip();

    this.f.opponentsToSkip.markAsUntouched();
    this.scheduleForm.updateValueAndValidity();

  }

  // =====================================
  // 10. WEEKDAY SELECTION
  // =====================================

  isWeekdaySelected(day: DayOfWeek): boolean {

    return this.allowedDaysOfWeek.includes(day);

  }


  toggleWeekday(
    day: DayOfWeek,
    checked: boolean
  ): void {
    this.invalidatePreview();

    this.schedulingErrorMessage = '';
    this.validationSuccessMessage = '';

    if (checked) {

      if (!this.allowedDaysOfWeek.includes(day)) {

        this.allowedDaysOfWeek = [
          ...this.allowedDaysOfWeek,
          day
        ];

      }

    } else {

      this.allowedDaysOfWeek =
        this.allowedDaysOfWeek.filter(
          selectedDay => selectedDay !== day
        );

    }

  }


  // =====================================
  // 11. ADD SELECTED PLAYING DATE
  // =====================================

  addSelectedDate(): void {
    this.invalidatePreview();

    this.schedulingErrorMessage = '';
    this.validationSuccessMessage = '';

    const date = this.selectedDateInput;

    if (!date) {

      this.schedulingErrorMessage =
        'Please select a playing date.';

      return;

    }

    if (!this.isDateWithinRange(date)) {

      this.schedulingErrorMessage =
        'Playing date must be within the schedule date range.';

      return;

    }

    if (this.selectedDates.includes(date)) {

      this.schedulingErrorMessage =
        'This playing date has already been selected.';

      return;

    }

    if (this.excludedDates.includes(date)) {

      this.schedulingErrorMessage =
        'This date is already excluded. Remove the exclusion first.';

      return;

    }

    if (
      this.schedulingType === 'TWO_DAY' &&
      this.selectedDates.length >= 2
    ) {

      this.schedulingErrorMessage =
        'TWO_DAY scheduling allows exactly 2 playing dates.';

      return;

    }

    if (
      this.schedulingType === 'THREE_DAY' &&
      this.selectedDates.length >= 3
    ) {

      this.schedulingErrorMessage =
        'THREE_DAY scheduling allows exactly 3 playing dates.';

      return;

    }

    this.selectedDates = [
      ...this.selectedDates,
      date
    ].sort();

    this.selectedDateInput = '';

  }


  // =====================================
  // 12. REMOVE SELECTED DATE
  // =====================================

  removeSelectedDate(date: string): void {
    this.invalidatePreview();

    this.selectedDates =
      this.selectedDates.filter(
        selectedDate => selectedDate !== date
      );

    this.schedulingErrorMessage = '';
    this.validationSuccessMessage = '';

  }


  // =====================================
  // 13. ADD EXCLUDED DATE
  // =====================================

  addExcludedDate(): void {
    this.invalidatePreview();

    this.schedulingErrorMessage = '';
    this.validationSuccessMessage = '';

    const date = this.excludedDateInput;

    if (!date) {

      this.schedulingErrorMessage =
        'Please select an excluded date.';

      return;

    }

    if (!this.isDateWithinRange(date)) {

      this.schedulingErrorMessage =
        'Excluded date must be within the schedule date range.';

      return;

    }

    if (this.excludedDates.includes(date)) {

      this.schedulingErrorMessage =
        'This date has already been excluded.';

      return;

    }

    if (this.selectedDates.includes(date)) {

      this.schedulingErrorMessage =
        'This date is selected as a playing date. Remove it from selected dates first.';

      return;

    }

    this.excludedDates = [
      ...this.excludedDates,
      date
    ].sort();

    this.excludedDateInput = '';

  }


  // =====================================
  // 14. REMOVE EXCLUDED DATE
  // =====================================

  removeExcludedDate(date: string): void {
    this.invalidatePreview();

    this.excludedDates =
      this.excludedDates.filter(
        excludedDate => excludedDate !== date
      );

    this.schedulingErrorMessage = '';
    this.validationSuccessMessage = '';

  }


  // =====================================
  // 15. DATE RANGE CHECK
  // =====================================

  isDateWithinRange(date: string): boolean {

    const startDate = this.f.startDate.value;
    const endDate = this.f.endDate.value;

    if (!startDate || !endDate) {
      return false;
    }

    return date >= startDate && date <= endDate;

  }


  // =====================================
  // 16. PLAYING DATE VALIDATION
  // =====================================

  validateSchedulingConfiguration(showErrors = true): boolean {

    if (showErrors) this.schedulingErrorMessage = '';

    const type = this.schedulingType;

    if (type === 'WEEKLY' || type === 'WEEKEND') {

      if (this.allowedDaysOfWeek.length === 0) {

        if (showErrors) this.schedulingErrorMessage =
          'Please select at least one playing weekday.';

        return false;

      }

    }

    if (type === 'WEEKEND') {

      const invalidDays =
        this.allowedDaysOfWeek.some(
          day =>
            day !== 'SATURDAY' &&
            day !== 'SUNDAY'
        );

      if (invalidDays) {

        if (showErrors) this.schedulingErrorMessage =
          'Weekend scheduling only allows Saturday and Sunday.';

        return false;

      }

    }

    if (
      type === 'TWO_DAY' &&
      this.selectedDates.length !== 2
    ) {

      if (showErrors) this.schedulingErrorMessage =
        'Please select exactly 2 playing dates.';

      return false;

    }

    if (
      type === 'THREE_DAY' &&
      this.selectedDates.length !== 3
    ) {

      if (showErrors) this.schedulingErrorMessage =
        'Please select exactly 3 playing dates.';

      return false;

    }

    if (
      type === 'CUSTOM' &&
      this.selectedDates.length === 0
    ) {

      if (showErrors) this.schedulingErrorMessage =
        'Please select at least one playing date.';

      return false;

    }

    const datesToCheck = [
      ...this.selectedDates,
      ...this.excludedDates
    ];

    if (
      datesToCheck.some(
        date => !this.isDateWithinRange(date)
      )
    ) {

      if (showErrors) this.schedulingErrorMessage =
        'All selected and excluded dates must be within the schedule date range.';

      return false;

    }

    if (
      this.selectedDates.some(
        date => this.excludedDates.includes(date)
      )
    ) {

      if (showErrors) this.schedulingErrorMessage =
        'A playing date cannot also be excluded.';

      return false;

    }

    // Verify that the scheduling rules leave
    // at least one available playing date.
    const startDate = this.f.startDate.value;
    const endDate = this.f.endDate.value;

    if (!startDate || !endDate) {
      return false;
    }

    const excluded = new Set(this.excludedDates);
    let availableDates = 0;

    if (
      type === 'TWO_DAY' ||
      type === 'THREE_DAY' ||
      type === 'CUSTOM'
    ) {

      availableDates = this.selectedDates.filter(
        date => !excluded.has(date)
      ).length;

    } else {

      const current = new Date(`${startDate}T00:00:00`);
      const last = new Date(`${endDate}T00:00:00`);

      const jsWeekdays: DayOfWeek[] = [
        'SUNDAY',
        'MONDAY',
        'TUESDAY',
        'WEDNESDAY',
        'THURSDAY',
        'FRIDAY',
        'SATURDAY'
      ];

      while (current <= last) {

        const date =
          `${current.getFullYear()}-` +
          `${String(current.getMonth() + 1).padStart(2, '0')}-` +
          `${String(current.getDate()).padStart(2, '0')}`;

        const day = jsWeekdays[current.getDay()];

        const dayAllowed =
          type === 'DAILY' ||
          this.allowedDaysOfWeek.includes(day);

        if (dayAllowed && !excluded.has(date)) {
          availableDates++;
          break;
        }

        current.setDate(current.getDate() + 1);

      }

    }

    if (availableDates === 0) {

      if (showErrors) this.schedulingErrorMessage =
        'No available playing dates remain after applying scheduling rules and exclusions.';

      return false;

    }

    return true;

  }


  // =====================================
  // 17. BUILD API REQUEST
  // =====================================

  buildCreateRequest(): MatchScheduleCreateRequest {

    const form = this.scheduleForm.getRawValue();

    return {

      tournamentId: form.tournamentId!,

      name: form.name!.trim(),

      schedulingType:
        form.schedulingType as SchedulingType,

      leagueFormat: form.leagueFormat!,

      opponentsToSkip:
        form.leagueFormat === 'PARTIAL_ROUND_ROBIN'
          ? form.opponentsToSkip!
          : 0,

      playoffFormat: form.playoffFormat,

      qualifyingTeamCount: this.qualifyingTeamCount,

      // Competition and group configuration
      competitionFormat: form.competitionFormat,
      groupConfigurationId: this.isGroupBasedLeague ? form.groupConfigurationId : null,
      groupConfigurationVersion: this.isGroupBasedLeague ? form.groupConfigurationVersion : null,

      // Qualification and knockout configuration
      qualificationMethod: this.isKnockoutMappingRequired ? form.qualificationMethod : null,
      qualifiersPerGroup: this.isKnockoutMappingRequired ? form.qualifiersPerGroup : null,
      knockoutConfig: this.buildKnockoutConfig(),

      // Optional stage-specific rest configuration
      stageSpecificRestEnabled: form.stageSpecificRestEnabled && this.isStageRestApplicable,
      leagueToKnockoutGapMinutes: form.stageSpecificRestEnabled && this.isStageRestApplicable
        ? form.leagueToKnockoutGapMinutes : null,
      stageRestConfigs: this.buildStageRestConfigs(),

      startDate: form.startDate!,

      endDate: form.endDate!,

      allowedDaysOfWeek:
        [...this.allowedDaysOfWeek],

      selectedDates:
        [...this.selectedDates],

      excludedDates:
        [...this.excludedDates],

      dailyStartTime:
        `${form.dailyStartTime!}:00`,

      dailyEndTime:
        `${form.dailyEndTime!}:00`,

      matchDurationMinutes:
        form.matchDurationMinutes!,

      breakBetweenMatchesMinutes:
        form.breakBetweenMatchesMinutes!,

      minimumRestMinutes:
        form.minimumRestMinutes!,

      minimumMatchesBetweenAppearances:
        form.minimumMatchesBetweenAppearances!,

      maxMatchesPerTeamPerDay:
        form.maxMatchesPerTeamPerDay!,

      numberOfGrounds:
        form.numberOfGrounds!,

      randomSeed:
        form.randomSeed ?? null

    };

  }


  // =====================================
  // 18. VALIDATE FORM
  // =====================================


createSchedule(): void {

  if (this.saving) {
    return;
  }

  if (!this.canCreateSchedule || !this.validateRequest() || !this.canCreateSchedule) {
    return;
  }

  // =====================================
  // 3. BUILD CREATE REQUEST
  // =====================================

  const request = this.buildCreateRequest();

  // Configuration-only creation requires explicit acknowledgement.
  if (this.isConfigurationOnlyCreation && !window.confirm(
    `${this.configurationOnlyReason} Save a draft configuration without fixture simulation?`
  )) return;

  console.log(
    'Creating Match Schedule:',
    request
  );

  // =====================================
  // 4. CALL SPRING BOOT API
  // =====================================

  this.saving = true;

  defer(() => this.matchScheduleService.createSchedule(request)).pipe(
    throwIfEmpty(() => new Error('Empty creation response')),
    takeUntilDestroyed(this.destroyRef)
  ).subscribe({

      next: (response) => {

        this.saving = false;
        if (!response || typeof response.id !== 'string' || !response.id.trim() ||
            response.tournamentId !== request.tournamentId || response.name !== request.name ||
            response.competitionFormat !== request.competitionFormat || response.leagueFormat !== request.leagueFormat ||
            response.playoffFormat !== request.playoffFormat || response.status !== 'DRAFT' ||
            (request.competitionFormat === 'GROUP_BASED_LEAGUE' && response.groupConfigurationId !== request.groupConfigurationId)) {
          this.creationOutcomeUncertain = true;
          this.errorMessage = 'Unexpected creation response. Verify existing schedules before retrying.';
          return;
        }

        console.log(
          'Match Schedule Created Successfully:',
          response
        );

        this.router.navigate(
          ['/match-schedules'],
          {
            queryParams: {
              tournamentId: response.tournamentId
            }
          }
        );

      },

      error: (error: HttpErrorResponse) => {

        this.saving = false;

        console.error(
          'Failed to create Match Schedule:',
          error
        );

        if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500 ||
            (error.status >= 200 && error.status < 300)) {
          this.creationOutcomeUncertain = true;
          this.errorMessage = 'Creation outcome is uncertain. Verify existing schedules before retrying.';
          return;
        }
        if (error.status === 400) {

          this.errorMessage =
            error.error?.message ||
            'Invalid match schedule configuration.';

        } else if (error.status === 401) {

          this.errorMessage =
            'Your session has expired. Please log in again.';

        } else if (error.status === 403) {

          this.errorMessage =
            'You do not have permission to create a match schedule.';

        } else if (error.status === 409) {

          this.errorMessage =
            error.error?.message ||
            'A conflicting match schedule already exists.';

          if (request.competitionFormat === 'GROUP_BASED_LEAGUE' &&
              this.isGroupBasedLeague && this.f.tournamentId.value === request.tournamentId) {
            this.invalidatePreview();
            this.refreshGroupConfigurations();
            this.errorMessage += ' Please reselect and review the current group configuration before retrying.';
          }

        } else {

          this.errorMessage =
            'Unable to create match schedule. Please try again.';

        }

      }

    });

}


  // =====================================
  // 19. SHARED REQUEST VALIDATION
  // =====================================

  private validateRequest(): boolean {
  this.errorMessage = '';
  this.schedulingErrorMessage = '';
  this.validationSuccessMessage = '';

  // =====================================
  // 1. VALIDATE REACTIVE FORM
  // =====================================

  if (this.isPartialRoundRobin) {
    if (this.loadingTournamentTeams || !this.tournamentTeamsLoaded) {
      this.errorMessage = this.tournamentTeamsError || 'Select a tournament and wait for its teams to load.';
      return false;
    }
    if (!this.validSkipOptions.includes(this.opponentsToSkip)) {
      this.errorMessage = 'No valid opponent skip selection for the active tournament teams.';
      return false;
    }
  }

  const configurationError = this.requestConfigurationError;
  if (configurationError) {
    this.errorMessage = configurationError;
    return false;
  }

  this.onPlayoffFormatChange();

  if (this.scheduleForm.invalid) {

    this.scheduleForm.markAllAsTouched();

    this.errorMessage =
      'Please correct the highlighted form fields.';

    return false;
  }

  // =====================================
  // 2. VALIDATE SCHEDULING CONFIGURATION
  // =====================================

  if (!this.validateSchedulingConfiguration()) {
    return false;
  }

    return true;
  }

  // =====================================
  // 20. INVALIDATE STALE PREVIEW
  // =====================================

  private invalidatePreview(): void {
    this.previewRevision++;
    this.verifiedRequestKey = null;
    this.previewResponse = null;
    this.previewErrorMessage = '';
  }

  // =====================================
  // 21. SMART SCHEDULE PREVIEW
  // =====================================

  previewSchedule(): void {
    if (this.previewLoading || this.saving || !this.canPreviewSchedule || this.canCreateSchedule) return;

    this.invalidatePreview();
    if (!this.validateRequest()) return;
    if (!this.tournamentTeamsLoaded || this.loadingTournamentTeams || this.activeTeamCount < 2) {
      this.previewErrorMessage = this.tournamentTeamsError || 'Select a tournament with at least two active teams.';
      return;
    }

    const request = this.buildCreateRequest();
    if (request.randomSeed !== null && !Number.isSafeInteger(request.randomSeed)) {
      this.previewErrorMessage = 'Enter a safe integer random seed.';
      return;
    }
    // Keep generated seeds within JavaScript's exact integer range.
    if (request.randomSeed === null) {
      request.randomSeed = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
      this.f.randomSeed.setValue(request.randomSeed);
    }
    const requestKey = JSON.stringify(request);
    const revision = this.previewRevision;
    this.previewLoading = true;

    this.matchScheduleService.previewSchedule(request).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: response => {
        this.previewLoading = false;
        if (revision !== this.previewRevision) return;
        this.previewResponse = response;
        this.verifiedRequestKey = requestKey;
      },
      error: (error: HttpErrorResponse) => {
        this.previewLoading = false;
        if (revision !== this.previewRevision) return;
        this.previewErrorMessage = error.error?.message || 'Unable to preview match schedule. Please try again.';
      }
    });
  }

  // =====================================
  // 22. MANDATORY PREVIEW ACTION CONTROL
  // =====================================

  get isConfigurationOnlyCreation(): boolean {
    return this.isGroupBasedLeague || this.hasUnsupportedStageRest;
  }

  get configurationOnlyReason(): string {
    if (this.isGroupBasedLeague) {
      return 'Group-based creation saves a draft without Smart Schedule Preview.';
    }
    return this.hasUnsupportedStageRest
      ? 'Positive stage-specific rest is not supported by fixture simulation yet.'
      : '';
  }

  get canValidateConfiguration(): boolean {
    const seed = this.f.randomSeed.value;
    return this.scheduleForm.valid &&
      !this.loadingTournaments && !this.loadingTournamentTeams &&
      this.tournamentTeamsLoaded && this.activeTeamCount >= 2 &&
      (!this.isPartialRoundRobin || this.validSkipOptions.includes(this.opponentsToSkip)) &&
      !this.requestConfigurationError &&
      (seed === null || Number.isSafeInteger(seed)) &&
      this.validateSchedulingConfiguration(false);
  }

  get canPreviewSchedule(): boolean {
    return !this.isConfigurationOnlyCreation && this.canValidateConfiguration;
  }

  get canCreateSchedule(): boolean {
    if (this.creationOutcomeUncertain || this.saving || this.previewLoading || !this.canValidateConfiguration) return false;
    if (this.isConfigurationOnlyCreation) return true;
    const preview = this.previewResponse;
    return this.canPreviewSchedule && !this.previewLoading &&
      !!preview && preview.previewSuccessful === true && preview.readyToCreate === true &&
      preview.configurationValid === true && preview.simulationPerformed === true &&
      preview.analysis?.validationPerformed === true &&
      preview.analysis.allMandatoryConstraintsSatisfied === true &&
      Number.isSafeInteger(preview.totalMatches) && preview.totalMatches > 0 &&
      preview.totalAllocatedMatches === preview.totalMatches &&
      this.verifiedRequestKey === JSON.stringify(this.buildCreateRequest());
  }


  // =====================================
  // 23. TOURNAMENT GROUP API INTEGRATION
  // =====================================

  private initializeGroupConfigurationLoading(): void {
    const context$ = combineLatest([
      this.f.tournamentId.valueChanges.pipe(
        startWith(this.f.tournamentId.value), distinctUntilChanged()
      ),
      this.f.competitionFormat.valueChanges.pipe(
        startWith(this.f.competitionFormat.value), distinctUntilChanged()
      )
    ]);

    combineLatest([
      context$,
      this.groupConfigurationsRefresh$.pipe(startWith(undefined))
    ]).pipe(
      switchMap(([[tournamentId, format]]) => {
        this.groupConfigurations = [];
        this.groupConfigurationsError = '';
        this.f.groupConfigurationId.setValue(null);
        this.loadingGroupConfigurations = !!tournamentId && format === 'GROUP_BASED_LEAGUE';

        if (!tournamentId || format !== 'GROUP_BASED_LEAGUE') {
          return of({ configurations: [] as TournamentGroupConfigurationResponse[], error: '' });
        }

        return defer(() => this.tournamentGroupService.getConfigurationsByTournament(tournamentId)).pipe(
          throwIfEmpty(() => new Error('Empty group list response')),
          map(configurations => ({
            configurations: configurations.filter(configuration =>
              configuration?.tournamentId === tournamentId &&
              this.isSelectableGroupConfiguration(configuration)
            ),
            error: ''
          })),
          catchError(() => of({
            configurations: [] as TournamentGroupConfigurationResponse[],
            error: 'Unable to load group configurations. Please retry.'
          }))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.groupConfigurations = result.configurations;
      this.groupConfigurationsError = result.error;
      this.loadingGroupConfigurations = false;
      if (!this.loadingGroupConfigurationDetails) this.syncGroupQualification();
    });

    combineLatest([
      context$,
      this.f.groupConfigurationId.valueChanges.pipe(startWith(this.f.groupConfigurationId.value)),
      this.groupConfigurationDetailsRefresh$.pipe(startWith(undefined))
    ]).pipe(
      switchMap(([[tournamentId, format], configurationId]) => {
        const refreshingSameConfiguration = !!configurationId &&
          this.selectedGroupConfiguration?.id === configurationId &&
          this.selectedGroupConfiguration?.tournamentId === tournamentId &&
          format === 'GROUP_BASED_LEAGUE';
        this.selectedGroupConfiguration = null;
        if (!refreshingSameConfiguration) this.syncGroupQualification();
        this.groupConfigurationDetailsError = '';
        this.f.groupConfigurationVersion.setValue(null, { emitEvent: false });
        this.invalidatePreview();
        this.loadingGroupConfigurationDetails = false;

        if (!tournamentId || format !== 'GROUP_BASED_LEAGUE' || !configurationId) {
          return of({ configuration: null, error: '' });
        }

        if (!this.groupConfigurations.some(configuration => configuration.id === configurationId)) {
          return of({ configuration: null, error: 'Please select an available group configuration.' });
        }

        this.loadingGroupConfigurationDetails = true;
        return defer(() => this.tournamentGroupService.getConfiguration(configurationId)).pipe(
          throwIfEmpty(() => new Error('Empty group detail response')),
          map(configuration => {
            if (!configuration || configuration.id !== configurationId ||
                configuration.tournamentId !== tournamentId ||
                !this.isSelectableGroupConfiguration(configuration)) {
              return { configuration: null, error: 'The selected group configuration is no longer available. Refresh the list.' };
            }
            return { configuration, error: '' };
          }),
          catchError(() => of({ configuration: null, error: 'Unable to load group configuration details. Please retry.' }))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.selectedGroupConfiguration = result.configuration;
      this.groupConfigurationDetailsError = result.error;
      this.f.groupConfigurationVersion.setValue(result.configuration?.version ?? null, { emitEvent: false });
      this.loadingGroupConfigurationDetails = false;
      this.syncGroupQualification();
      this.invalidatePreview();
    });
  }

  private isSelectableGroupConfiguration(configuration: TournamentGroupConfigurationResponse): boolean {
    return !!configuration && typeof configuration.id === 'string' && !!configuration.id.trim() &&
      configuration.status === 'READY' && Number.isSafeInteger(configuration.version) &&
      configuration.version >= 0 && Number.isSafeInteger(configuration.version + 1);
  }

  refreshGroupConfigurations(): void {
    if (!this.saving) this.groupConfigurationsRefresh$.next();
  }

  refreshSelectedGroupConfiguration(): void {
    if (!this.saving) this.groupConfigurationDetailsRefresh$.next();
  }

  // =====================================
  // 24. COMPETITION FORMAT CHANGE
  // =====================================

  private onCompetitionFormatChange(): void {
    this.invalidatePreview();
    this.errorMessage = '';
    this.validationSuccessMessage = '';

    // The group API context subscription clears the selection and version.
    // Do not suppress its selection events here.
    if (this.isGroupBasedLeague) {
      this.f.groupConfigurationId.addValidators(Validators.required);
      this.f.groupConfigurationVersion.addValidators(Validators.required);
    } else {
      this.f.groupConfigurationId.removeValidators(Validators.required);
      this.f.groupConfigurationVersion.removeValidators(Validators.required);
    }

    this.scheduleForm.patchValue({
      leagueFormat: 'SINGLE_ROUND_ROBIN',
      opponentsToSkip: 0,
      playoffFormat: 'NONE',
      qualifyingTeamCount: 0,
      qualificationMethod: null,
      qualifiersPerGroup: null,
      knockoutMappingMethod: 'MANUAL',
      knockoutMappingTiming: 'BEFORE_LEAGUE',
      avoidSameGroupInFirstRound: true,
      stageSpecificRestEnabled: false,
      leagueToKnockoutGapMinutes: null
    }, { emitEvent: false });
    this.f.stageRestConfigs.clear({ emitEvent: false });
    this.syncGroupQualification();
    this.syncKnockoutConfiguration();
    this.f.groupConfigurationId.updateValueAndValidity({ emitEvent: false });
    this.f.groupConfigurationVersion.updateValueAndValidity({ emitEvent: false });
    this.scheduleForm.updateValueAndValidity({ emitEvent: false });
  }

  // =====================================
  // 25. DYNAMIC GROUP QUALIFICATION
  // =====================================

  get groupTeamCounts(): number[] {
    const configuration = this.selectedGroupConfiguration;
    if (!this.isGroupBasedLeague || !configuration ||
        configuration.id !== this.f.groupConfigurationId.value ||
        configuration.tournamentId !== this.f.tournamentId.value ||
        !this.isSelectableGroupConfiguration(configuration) ||
        configuration.version !== this.f.groupConfigurationVersion.value ||
        this.loadingGroupConfigurations || this.loadingGroupConfigurationDetails ||
        this.groupConfigurationsError || this.groupConfigurationDetailsError) return [];
    if (this.validateGroupAllocation(configuration)) return [];
    const sizes = configuration.groups.map(group => group.totalTeams);
    return sizes.length >= 2 && sizes.every(n => Number.isSafeInteger(n) && n >= 2)
      ? sizes : [];
  }

  get validQualifiersPerGroupOptions(): number[] {
    const sizes = this.groupTeamCounts;
    if (!sizes.length) return [];
    const minimum = Math.min(...sizes);
    return this.supportedQualifyingTeamCounts
      .map(count => count / sizes.length)
      .filter(count => Number.isInteger(count) && count >= 1 && count <= minimum);
  }

  get groupQualifyingTeamCount(): number {
    const count = this.f.qualifiersPerGroup.value;
    return this.isGroupBasedLeague && this.playoffFormat === 'SINGLE_ELIMINATION' &&
      count !== null && this.validQualifiersPerGroupOptions.includes(count)
      ? count * this.groupTeamCounts.length : 0;
  }

  get groupQualificationError(): string {
    if (!this.isGroupBasedLeague || this.playoffFormat !== 'SINGLE_ELIMINATION') return '';
    if (!this.groupTeamCounts.length) return 'Select a valid group configuration first.';
    if (!this.validQualifiersPerGroupOptions.length) {
      return 'No supported knockout qualification count is available for these groups.';
    }
    if (this.groupQualifyingTeamCount <= 0) return 'Select a valid number of qualifiers per group.';
    return this.isKnockoutStageCalculationValid ? '' : 'Invalid knockout stage calculation.';
  }

  get qualificationSummaryAvailable(): boolean {
    return this.isKnockoutMappingRequired && !this.groupConfigurationError &&
      !this.groupQualificationError;
  }

  get groupQualificationSummary(): ReadonlyArray<{
    groupId: string; groupName: string; totalTeams: number;
    qualifiers: number; qualificationRate: number;
  }> {
    if (!this.qualificationSummaryAvailable || !this.selectedGroupConfiguration) return [];
    const qualifiers = this.f.qualifiersPerGroup.value!;
    return this.selectedGroupConfiguration.groups.map(group => ({
      groupId: group.id, groupName: group.name, totalTeams: group.totalTeams,
      qualifiers, qualificationRate: qualifiers * 100 / group.totalTeams
    }));
  }

  get totalNonQualifyingTeams(): number | null {
    return this.qualificationSummaryAvailable
      ? this.activeTeamCount - this.groupQualifyingTeamCount : null;
  }

  get overallQualificationRate(): number | null {
    return this.qualificationSummaryAvailable && this.activeTeamCount > 0
      ? this.groupQualifyingTeamCount * 100 / this.activeTeamCount : null;
  }

  get minimumQualificationRate(): number | null {
    const rows = this.groupQualificationSummary;
    return rows.length ? Math.min(...rows.map(row => row.qualificationRate)) : null;
  }

  get maximumQualificationRate(): number | null {
    const rows = this.groupQualificationSummary;
    return rows.length ? Math.max(...rows.map(row => row.qualificationRate)) : null;
  }

  get hasUnequalGroupSizes(): boolean {
    const sizes = this.groupTeamCounts;
    return sizes.length > 1 && Math.min(...sizes) !== Math.max(...sizes);
  }

  get allTeamsQualify(): boolean {
    return this.qualificationSummaryAvailable && this.totalNonQualifyingTeams === 0;
  }

  get qualificationFairnessWarning(): string {
    const min = this.minimumQualificationRate;
    const max = this.maximumQualificationRate;
    return min !== null && max !== null && this.hasUnequalGroupSizes
      ? `Group qualification rates range from ${min.toFixed(1)}% to ${max.toFixed(1)}% because group sizes differ.` : '';
  }

  private syncGroupQualification(): void {
    const control = this.f.qualifiersPerGroup;
    const enabled = this.isGroupBasedLeague && this.playoffFormat === 'SINGLE_ELIMINATION';
    if (enabled) {
      control.addValidators(Validators.required);
      this.f.qualificationMethod.setValue('FIXED_PER_GROUP', { emitEvent: false });
      if (control.value !== null && !this.validQualifiersPerGroupOptions.includes(control.value)) {
        control.setValue(null, { emitEvent: false });
      }
    } else {
      control.removeValidators(Validators.required);
      control.setValue(null, { emitEvent: false });
      this.f.qualificationMethod.setValue(null, { emitEvent: false });
    }
    control.updateValueAndValidity({ emitEvent: false });
    if (this.isGroupBasedLeague) {
      this.f.qualifyingTeamCount.setValue(this.groupQualifyingTeamCount, { emitEvent: false });
    }
    this.syncStageRestConfiguration();
  }

  // =====================================
  // 26. KNOCKOUT MAPPING CONFIGURATION
  // =====================================

  get isKnockoutMappingRequired(): boolean {
    return this.isGroupBasedLeague && this.playoffFormat === 'SINGLE_ELIMINATION';
  }

  get knockoutConfigurationError(): string {
    if (!this.isKnockoutMappingRequired) return '';
    if (!this.knockoutMappingMethods.some(option => option.value === this.f.knockoutMappingMethod.value)) {
      return 'Select a valid knockout mapping method.';
    }
    if (!this.knockoutMappingTimings.some(option => option.value === this.f.knockoutMappingTiming.value)) {
      return 'Select a valid knockout mapping timing.';
    }
    if (typeof this.f.avoidSameGroupInFirstRound.value !== 'boolean') {
      return 'Select a valid same-group avoidance setting.';
    }
    return '';
  }

  get knockoutMappingTimingWarning(): string {
    return this.isKnockoutMappingRequired && this.f.knockoutMappingTiming.value === 'AFTER_LEAGUE'
      ? 'Final knockout mapping confirmation is currently blocked until verified league results are supported.' : '';
  }

  private syncKnockoutConfiguration(): void {
    if (!this.isKnockoutMappingRequired) {
      this.scheduleForm.patchValue({
        knockoutMappingMethod: 'MANUAL',
        knockoutMappingTiming: 'BEFORE_LEAGUE',
        avoidSameGroupInFirstRound: true
      }, { emitEvent: false });
    }
  }

  buildKnockoutConfig(): MatchScheduleKnockoutConfigRequest | null {
    if (!this.isKnockoutMappingRequired) return null;
    return {
      mappingMethod: this.f.knockoutMappingMethod.value,
      mappingTiming: this.f.knockoutMappingTiming.value,
      avoidSameGroupInFirstRound: this.f.avoidSameGroupInFirstRound.value
    };
  }

  // Stage counts only; no participant assignments or fixture simulation.
  get knockoutStageBreakdown(): ReadonlyArray<{
    matchStage: KnockoutRestStage;
    stageLabel: string;
    matchCount: number;
  }> {
    const count = this.groupQualifyingTeamCount;
    if (!this.isKnockoutMappingRequired || !count) return [];
    const rounds: { teams: number; matchStage: KnockoutRestStage; stageLabel: string }[] = [
      { teams: 32, matchStage: 'ROUND_OF_32', stageLabel: 'Round of 32' },
      { teams: 16, matchStage: 'ROUND_OF_16', stageLabel: 'Round of 16' },
      { teams: 8, matchStage: 'QUARTERFINAL', stageLabel: 'Quarterfinal' },
      { teams: 4, matchStage: 'SEMIFINAL', stageLabel: 'Semifinal' },
      { teams: 2, matchStage: 'FINAL', stageLabel: 'Final' }
    ];
    return rounds.filter(round => round.teams <= count).map(round => ({
      matchStage: round.matchStage,
      stageLabel: round.stageLabel,
      matchCount: round.teams / 2
    }));
  }

  get knockoutStartingStage(): string | null {
    return this.knockoutStageBreakdown[0]?.stageLabel ?? null;
  }

  get totalKnockoutStages(): number {
    return this.knockoutStageBreakdown.length;
  }

  get totalKnockoutMatches(): number {
    return this.knockoutStageBreakdown.reduce((sum, stage) => sum + stage.matchCount, 0);
  }

  get isKnockoutStageCalculationValid(): boolean {
    const count = this.groupQualifyingTeamCount;
    return count >= 2 && this.totalKnockoutStages === Math.log2(count) &&
      this.totalKnockoutMatches === count - 1;
  }

  // =====================================
  // 27. STAGE-SPECIFIC REST CONFIGURATION
  // =====================================

  get isStageRestApplicable(): boolean {
    return this.availableStageRestStages.length > 0;
  }

  get availableStageRestStages(): KnockoutRestStage[] {
    if (this.isGroupBasedLeague) {
      return this.knockoutStageBreakdown.map(stage => stage.matchStage);
    }
    switch (this.playoffFormat) {
      case 'TOP_2_FINAL': return ['FINAL'];
      case 'TOP_3_PLAYOFF':
      case 'TOP_4_SEMIFINAL': return ['SEMIFINAL', 'FINAL'];
      case 'TOP_4_PLAYOFF': return ['QUALIFIER_1', 'ELIMINATOR', 'QUALIFIER_2', 'FINAL'];
      default: return [];
    }
  }

  get stageRestControls() {
    return this.f.stageRestConfigs;
  }

  private syncStageRestConfiguration(): void {
    if (this.isKnockoutMappingRequired && this.loadingGroupConfigurationDetails &&
        this.f.stageSpecificRestEnabled.value) return;
    const stages = this.availableStageRestStages;
    const rows = this.stageRestControls;
    if (!stages.length || !this.f.stageSpecificRestEnabled.value) {
      if (!stages.length) {
        this.f.stageSpecificRestEnabled.setValue(false, { emitEvent: false });
      }
      this.f.leagueToKnockoutGapMinutes.setValue(null, { emitEvent: false });
      rows.clear({ emitEvent: false });
      return;
    }
    const existing = new Map(rows.controls.map(row => [row.controls.matchStage.value, row] as const));
    if (rows.length === stages.length && stages.every((stage, i) => rows.at(i).controls.matchStage.value === stage)) return;
    rows.clear({ emitEvent: false });
    for (const stage of stages) {
      rows.push(existing.get(stage) ?? this.fb.group({
        matchStage: this.fb.nonNullable.control<KnockoutRestStage>(stage),
        minimumRestMinutes: this.fb.control<number | null>(null, [
          Validators.min(0), Validators.max(2147483647), optionalSafeIntegerValidator
        ])
      }), { emitEvent: false });
    }
  }

  get stageRestConfigurationError(): string {
    if (!this.f.stageSpecificRestEnabled.value) return '';
    if (!this.isStageRestApplicable) return 'Select an applicable playoff format and qualification count.';
    const gap = this.f.leagueToKnockoutGapMinutes.value;
    if (gap !== null && (!Number.isSafeInteger(gap) || gap < 0 || gap > 2147483647)) {
      return 'League-to-knockout gap must be a non-negative 32-bit integer.';
    }
    const seen = new Set<KnockoutRestStage>();
    for (const row of this.stageRestControls.getRawValue()) {
      if (!this.availableStageRestStages.includes(row.matchStage) || seen.has(row.matchStage)) {
        return 'Invalid or duplicate stage rest configuration.';
      }
      seen.add(row.matchStage);
      const minutes = row.minimumRestMinutes;
      if (minutes !== null && (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > 2147483647)) {
        return 'Stage rest minutes must be a non-negative 32-bit integer.';
      }
    }
    return '';
  }

  buildStageRestConfigs(): MatchScheduleStageRestConfigRequest[] {
    if (!this.f.stageSpecificRestEnabled.value || !this.isStageRestApplicable) return [];
    return this.stageRestControls.getRawValue().flatMap(row =>
      row.minimumRestMinutes === null ? [] : [{
        matchStage: row.matchStage,
        minimumRestMinutes: row.minimumRestMinutes
      }]);
  }

  // =====================================
  // 28. COMPETITION AND REQUEST VALIDATION
  // =====================================

  private validateGroupAllocation(configuration: TournamentGroupConfigurationResponse): string {
    if (!this.tournamentTeamsLoaded || this.loadingTournamentTeams || this.tournamentTeamsError) {
      return 'Wait for a valid tournament roster.';
    }
    const groups = configuration.groups;
    const eligible = new Set(this.activeTournamentTeams.map(team => team.id));
    const groupIds = new Set<string>();
    const orders = new Set<number>();
    const allocated = new Set<string>();
    if (!Array.isArray(groups) || groups.length < 2 || groups.length !== configuration.totalGroups ||
        eligible.size !== this.activeTeamCount || configuration.totalEligibleTeams !== eligible.size ||
        configuration.totalUnallocatedTeams !== 0) return 'Group allocation counts are inconsistent.';
    for (const group of groups) {
      if (!group || typeof group.id !== 'string' || !group.id.trim() || groupIds.has(group.id) ||
          group.configurationId !== configuration.id || !Number.isSafeInteger(group.displayOrder) ||
          orders.has(group.displayOrder) || typeof group.name !== 'string' || !group.name.trim() ||
          !Array.isArray(group.teams) || group.teams.length < 2 || group.totalTeams !== group.teams.length) {
        return 'Invalid group identity, assignment or minimum group size.';
      }
      groupIds.add(group.id);
      orders.add(group.displayOrder);
      for (const team of group.teams) {
        if (!team || team.configurationId !== configuration.id || team.groupId !== group.id ||
            team.status !== 'ACTIVE' || !eligible.has(team.tournamentTeamId)) {
          return 'The configuration contains an inactive or ineligible team.';
        }
        if (allocated.has(team.tournamentTeamId)) return 'A tournament team is allocated more than once.';
        allocated.add(team.tournamentTeamId);
      }
    }
    if (allocated.size !== eligible.size || configuration.totalAllocatedTeams !== allocated.size) {
      return 'Not all active tournament teams are allocated.';
    }
    if (configuration.allocationMethod === 'RANDOM') {
      const sizes = groups.map(group => group.teams.length);
      if (!Number.isSafeInteger(configuration.randomSeed) || Math.max(...sizes) - Math.min(...sizes) > 1) {
        return 'Invalid random allocation seed or group balance.';
      }
    } else if (configuration.allocationMethod !== 'MANUAL' || configuration.randomSeed !== null) {
      return 'Invalid allocation method or seed.';
    }
    return '';
  }

  get groupConfigurationError(): string {
    if (!this.isGroupBasedLeague) return '';
    if (this.loadingGroupConfigurations || this.loadingGroupConfigurationDetails) {
      return 'Wait for group configuration loading to complete.';
    }
    if (this.groupConfigurationsError || this.groupConfigurationDetailsError) {
      return this.groupConfigurationsError || this.groupConfigurationDetailsError;
    }
    const configuration = this.selectedGroupConfiguration;
    if (!configuration || configuration.id !== this.f.groupConfigurationId.value ||
        configuration.tournamentId !== this.f.tournamentId.value ||
        !this.isSelectableGroupConfiguration(configuration) ||
        configuration.version !== this.f.groupConfigurationVersion.value) {
      return 'Select a current READY group configuration.';
    }
    const allocationError = this.validateGroupAllocation(configuration);
    if (allocationError) return allocationError;
    const sizes = this.groupTeamCounts;
    const allocated = sizes.reduce((sum, size) => sum + size, 0);
    if (!sizes.length || sizes.length !== configuration.totalGroups ||
        allocated !== configuration.totalAllocatedTeams ||
        allocated !== configuration.totalEligibleTeams ||
        configuration.totalUnallocatedTeams !== 0 ||
        !this.tournamentTeamsLoaded || this.loadingTournamentTeams ||
        allocated !== this.activeTeamCount) {
      return 'Group allocation must include all active tournament teams. Refresh the configuration if needed.';
    }
    if (this.leagueFormat !== 'SINGLE_ROUND_ROBIN' || this.opponentsToSkip !== 0) {
      return 'Group-Based League requires Single Round Robin with no skipped opponents.';
    }
    if (this.isKnockoutMappingRequired && this.f.qualificationMethod.value !== 'FIXED_PER_GROUP') {
      return 'Select fixed qualification per group.';
    }
    return '';
  }

  get requestConfigurationError(): string {
    if (!this.competitionFormats.some(option => option.value === this.competitionFormat)) {
      return 'Select a valid competition format.';
    }
    if (!this.availableLeagueFormats.some(option => option.value === this.leagueFormat)) {
      return 'Select a valid league format.';
    }
    const seed = this.f.randomSeed.value;
    if (seed !== null && !Number.isSafeInteger(seed)) {
      return 'Enter a safe integer random seed.';
    }
    return this.groupConfigurationError || this.playoffConfigurationError ||
      this.stageRestConfigurationError;
  }

  // Positive stage-specific rest is not yet supported by fixture simulation.
  get hasUnsupportedStageRest(): boolean {
    return this.f.stageSpecificRestEnabled.value &&
      ((this.f.leagueToKnockoutGapMinutes.value ?? 0) > 0 ||
        this.buildStageRestConfigs().some(row => row.minimumRestMinutes > 0));
  }

}
