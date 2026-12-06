import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, Output, EventEmitter, OnChanges, OnDestroy, SimpleChanges, inject, ChangeDetectorRef } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { forkJoin, Subscription } from 'rxjs';
import { MatchScheduleService } from '../../../../core/services/match-schedule';
import { MatchScheduleResponse } from '../../../../core/models/match-schedule/match-schedule.model';
import { MatchScheduleKnockoutConfigResponse } from '../../../../core/models/match-schedule/match-schedule-configuration.model';
import { KnockoutQualificationResponse, KnockoutMappingResponse, KnockoutMappingSlotRequest } from '../../../../core/models/match-schedule/match-schedule-knockout.model';
import { SafeIntegerUtil } from '../../../../shared/utils/safe-integer.util';

// 1. VIEW MODELS
export interface KnockoutParticipantOption {
  key: string;
  groupId: string;
  groupName: string;
  qualificationRank: number;
  label: string;
}
type MappingRow = FormGroup<{
  bracketMatchNumber: FormControl<number>;
  homeParticipantKey: FormControl<string | null>;
  awayParticipantKey: FormControl<string | null>;
}>;

@Component({
  selector: 'app-manual-knockout-mapping',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './manual-knockout-mapping.html',
  styleUrl: './manual-knockout-mapping.scss'
})
export class ManualKnockoutMapping implements OnChanges, OnDestroy {
  // 2. INPUTS AND OUTPUTS
  @Input({ required: true }) schedule!: MatchScheduleResponse;
  @Input() actionsBlocked = false;
  @Input() leagueCompletionVerified = false;
  @Output() mappingSaved = new EventEmitter<KnockoutMappingResponse>();
  @Output() mappingConfirmed = new EventEmitter<KnockoutMappingResponse>();
  @Output() dirtyStateChanged = new EventEmitter<boolean>();
  @Output() busyStateChanged = new EventEmitter<boolean>();
  @Output() verificationChanged = new EventEmitter<boolean>();
  @Output() mappingLoaded = new EventEmitter<KnockoutMappingResponse>();

  // 3. DEPENDENCIES
  private readonly service = inject(MatchScheduleService);
  private readonly cdr = inject(ChangeDetectorRef);

  // 4. STATE
  configuration: MatchScheduleKnockoutConfigResponse | null = null;
  participantOptions: KnockoutParticipantOption[] = [];
  isLoading = false;
  isSaving = false;
  isConfirming = false;
  requiresRefresh = true;
  errorMessage = '';
  successMessage = '';
  private savedSnapshot: KnockoutMappingSlotRequest[] = [];
  private loadSub?: Subscription;
  private mutationSub?: Subscription;
  private formSub?: Subscription;
  private destroyed = false;
  private contextId = '';

  // 5. REACTIVE FORM
  readonly mappingForm = new FormGroup({ mappings: new FormArray<MappingRow>([]) });
  get rows(): FormArray<MappingRow> { return this.mappingForm.controls.mappings; }

  // 6. LIFECYCLE
  ngOnChanges(changes: SimpleChanges): void {
    if (!this.formSub) this.formSub = this.mappingForm.valueChanges.subscribe(() => {
      this.successMessage = '';
      this.dirtyStateChanged.emit(this.hasUnsavedChanges);
    });
    if (changes['schedule'] && this.schedule?.id !== this.contextId) {
      this.contextId = this.schedule.id;
      this.mutationSub?.unsubscribe();
      this.isSaving = this.isConfirming = false;
      this.configuration = null;
      this.participantOptions = [];
      this.savedSnapshot = [];
      this.rows.clear({ emitEvent: false });
      this.load();
    }
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    this.loadSub?.unsubscribe();
    this.mutationSub?.unsubscribe();
    this.formSub?.unsubscribe();
  }

  // 7. LOAD VERIFIED CONTEXT
  private load(): void {
    this.loadSub?.unsubscribe();
    const id = this.schedule.id;
    this.isLoading = true;
    this.requiresRefresh = true;
    this.errorMessage = this.successMessage = '';
    this.notifyState();
    this.loadSub = forkJoin({
      configuration: this.service.getKnockoutConfiguration(id),
      qualifiers: this.service.getKnockoutQualifiers(id),
      mapping: this.service.getKnockoutMappings(id)
    }).subscribe({
      next: ({ configuration, qualifiers, mapping }) => {
        if (this.destroyed || id !== this.contextId) return;
        this.isLoading = false;
        try {
          this.verifyContext(configuration, qualifiers, mapping);
          this.configuration = configuration;
          this.participantOptions = qualifiers.qualificationSlots.map(s => ({ ...s,
            key: this.key(s.groupId, s.qualificationRank), label: `${s.groupName} – Rank ${s.qualificationRank}` }));
          const slots = this.responseSlots(mapping);
          if (mapping.configuration.mappingStatus !== 'PENDING' && !this.validSlots(slots)) throw new Error('Saved mapping does not cover the qualification positions.');
          this.savedSnapshot = slots;
          this.restoreRows(slots);
          this.requiresRefresh = false;
          this.mappingLoaded.emit(mapping);
        } catch (error) { this.errorMessage = error instanceof Error ? error.message : 'Invalid knockout context.'; }
        this.notifyState();
      },
      error: error => { this.isLoading = false; this.handleError(error, true); }
    });
  }

  // 8. CROSS-RESPONSE VALIDATION
  private verifyContext(c: MatchScheduleKnockoutConfigResponse, q: KnockoutQualificationResponse, m: KnockoutMappingResponse): void {
    const s = this.schedule;
    if (s.competitionFormat !== 'GROUP_BASED_LEAGUE' || s.playoffFormat !== 'SINGLE_ELIMINATION' ||
        s.qualificationMethod !== 'FIXED_PER_GROUP' || !s.knockoutConfig ||
        c.mappingMethod !== 'MANUAL' || !this.sameSettings(c, s.knockoutConfig) ||
        !this.sameConfiguration(c, m.configuration) || q.version !== c.version ||
        q.matchScheduleId !== s.id || m.matchScheduleId !== s.id ||
        q.groupConfigurationId !== s.groupConfigurationId || q.groupConfigurationVersion !== s.groupConfigurationVersion ||
        q.qualifiersPerGroup !== s.qualifiersPerGroup || q.totalQualifiers !== s.qualifyingTeamCount || m.totalQualifiers !== q.totalQualifiers) {
      throw new Error('Knockout configuration changed or is inconsistent. Refresh schedule details.');
    }
    const names = new Map<string, string>();
    for (const slot of q.qualificationSlots) {
      if (names.has(slot.groupId) && names.get(slot.groupId) !== slot.groupName) throw new Error('Inconsistent group names.');
      names.set(slot.groupId, slot.groupName);
    }
  }
  private sameSettings(a: MatchScheduleKnockoutConfigResponse, b: MatchScheduleKnockoutConfigResponse): boolean {
    return a.id === b.id && a.mappingMethod === b.mappingMethod && a.mappingTiming === b.mappingTiming &&
      a.avoidSameGroupInFirstRound === b.avoidSameGroupInFirstRound && a.randomSeed === b.randomSeed;
  }
  private sameConfiguration(a: MatchScheduleKnockoutConfigResponse, b: MatchScheduleKnockoutConfigResponse): boolean {
    return this.sameSettings(a,b) && a.version === b.version && a.mappingStatus === b.mappingStatus && a.confirmedAt === b.confirmedAt && a.confirmedBy === b.confirmedBy;
  }

  // 9. PARTICIPANT OPTIONS
  private key(groupId: string, rank: number): string { return `${groupId}:${rank}`; }
  availableParticipants(current: string | null): KnockoutParticipantOption[] {
    const selected = new Set(this.rows.getRawValue().flatMap(r => [r.homeParticipantKey, r.awayParticipantKey]));
    return this.participantOptions.filter(p => p.key === current || !selected.has(p.key));
  }

  // 10. BUILD AND RESTORE ROWS
  private restoreRows(slots: KnockoutMappingSlotRequest[]): void {
    this.rows.clear({ emitEvent: false });
    for (let n = 1; n <= this.participantOptions.length / 2; n++) {
      const home = slots.find(s => s.bracketMatchNumber === n && s.participantSide === 'HOME');
      const away = slots.find(s => s.bracketMatchNumber === n && s.participantSide === 'AWAY');
      this.rows.push(new FormGroup({
        bracketMatchNumber: new FormControl(n, { nonNullable: true }),
        homeParticipantKey: new FormControl<string | null>(home ? this.key(home.groupId, home.qualificationRank) : null),
        awayParticipantKey: new FormControl<string | null>(away ? this.key(away.groupId, away.qualificationRank) : null)
      }), { emitEvent: false });
    }
    this.mappingForm.markAsPristine();
  }

  // 11. SELECTION AND PAYLOAD
  private currentSlots(): KnockoutMappingSlotRequest[] {
    const result: KnockoutMappingSlotRequest[] = [];
    for (const row of this.rows.getRawValue()) {
      for (const side of ['HOME', 'AWAY'] as const) {
        const key = side === 'HOME' ? row.homeParticipantKey : row.awayParticipantKey;
        const p = this.participantOptions.find(o => o.key === key);
        if (p) result.push({ groupId: p.groupId, qualificationRank: p.qualificationRank, bracketMatchNumber: row.bracketMatchNumber, participantSide: side });
      }
    }
    return result;
  }
  private responseSlots(response: KnockoutMappingResponse): KnockoutMappingSlotRequest[] {
    return response.mappings.map(m => ({ groupId: m.qualificationSlot.groupId, qualificationRank: m.qualificationSlot.qualificationRank, bracketMatchNumber: m.bracketMatchNumber, participantSide: m.participantSide }));
  }

  // 12. SUMMARY
  get assignedCount(): number { return new Set(this.currentSlots().map(s => this.key(s.groupId,s.qualificationRank))).size; }
  get remainingCount(): number { return this.participantOptions.length - this.assignedCount; }
  get startingStage(): string { return ({2:'Final',4:'Semifinal',8:'Quarterfinal',16:'Round of 16',32:'Round of 32'} as Record<number,string>)[this.participantOptions.length] ?? 'Knockout'; }
  get progress(): number { return this.participantOptions.length ? this.assignedCount * 100 / this.participantOptions.length : 0; }

  // 13. MANDATORY VALIDATION
  sameGroupConflict(row: MappingRow): boolean {
    const a = this.participantOptions.find(p => p.key === row.controls.homeParticipantKey.value);
    const b = this.participantOptions.find(p => p.key === row.controls.awayParticipantKey.value);
    return !!(this.configuration?.avoidSameGroupInFirstRound && a && b && a.groupId === b.groupId);
  }
  private validSlots(slots: KnockoutMappingSlotRequest[]): boolean {
    const count = this.participantOptions.length;
    if (![2,4,8,16,32].includes(count) || slots.length !== count) return false;
    const keys = new Set(slots.map(s => this.key(s.groupId,s.qualificationRank)));
    const positions = new Set(slots.map(s => `${s.bracketMatchNumber}:${s.participantSide}`));
    if (keys.size !== count || positions.size !== count || !this.participantOptions.every(p => keys.has(p.key))) return false;
    return slots.every(s => Number.isInteger(s.bracketMatchNumber) && s.bracketMatchNumber >= 1 && s.bracketMatchNumber <= count/2 &&
      ['HOME','AWAY'].includes(s.participantSide) && (!this.configuration?.avoidSameGroupInFirstRound || s.participantSide !== 'HOME' ||
        slots.find(a => a.bracketMatchNumber === s.bracketMatchNumber && a.participantSide === 'AWAY')?.groupId !== s.groupId));
  }
  get mappingValid(): boolean { return this.rows.length === this.participantOptions.length / 2 && this.validSlots(this.currentSlots()); }

  // 14. ACTION PERMISSIONS
  get busy(): boolean { return this.isLoading || this.isSaving || this.isConfirming; }
  get canEdit(): boolean {
    const c = this.configuration;
    return !!c && !this.busy && !this.actionsBlocked && !this.requiresRefresh && c.mappingStatus !== 'LOCKED' &&
      SafeIntegerUtil.isValidVersion(c.version + 1) && (c.mappingTiming === 'BEFORE_LEAGUE' ?
        this.schedule.status === 'DRAFT' && this.schedule.totalMatches === 0 :
        this.schedule.status === 'IN_PROGRESS' && this.leagueCompletionVerified);
  }
  get canSave(): boolean { return this.canEdit && this.mappingValid && this.hasUnsavedChanges; }
  get canConfirm(): boolean { return this.canEdit && this.configuration?.mappingStatus === 'DRAFT' && this.configuration.mappingTiming === 'BEFORE_LEAGUE' && this.mappingValid && !this.hasUnsavedChanges; }

  // 15. SAVE MAPPING
  saveMapping(): void {
    if (!this.canSave || !this.configuration) return;
    const snapshot = this.currentSlots();
    const c = { ...this.configuration };
    this.isSaving = true;
    this.errorMessage = this.successMessage = '';
    this.notifyState();
    this.mutationSub = this.service.saveManualKnockoutMapping(this.schedule.id, { expectedVersion: c.version, mappings: snapshot }).subscribe({
      next: r => this.acceptMutation(r,c,snapshot,false),
      error: e => { this.isSaving = false; this.handleError(e,false); }
    });
  }

  // 16. CONFIRM MAPPING
  confirmMapping(): void {
    if (!this.canConfirm || !this.configuration || !window.confirm('Confirm and lock this knockout mapping? Further editing will not be permitted.')) return;
    const c = { ...this.configuration };
    const snapshot = this.savedSnapshot.map(s => ({...s}));
    this.isConfirming = true;
    this.errorMessage = this.successMessage = '';
    this.notifyState();
    this.mutationSub = this.service.confirmKnockoutMapping(this.schedule.id,{expectedVersion:c.version}).subscribe({
      next: r => this.acceptMutation(r,c,snapshot,true),
      error: e => { this.isConfirming = false; this.handleError(e,false); }
    });
  }
  private acceptMutation(r: KnockoutMappingResponse, previous: MatchScheduleKnockoutConfigResponse, snapshot: KnockoutMappingSlotRequest[], confirmed: boolean): void {
    this.isSaving = this.isConfirming = false;
    const slots = this.responseSlots(r);
    if (r.matchScheduleId !== this.contextId || !this.sameSettings(previous,r.configuration) || r.configuration.version !== previous.version+1 ||
        r.configuration.mappingStatus !== (confirmed?'LOCKED':'DRAFT') || !this.validSlots(slots) || this.signature(slots) !== this.signature(snapshot)) {
      this.handleError(new Error('Unexpected mutation response. Refresh before retrying.'),true); return;
    }
    this.configuration = r.configuration;
    this.savedSnapshot = slots;
    this.restoreRows(slots);
    this.successMessage = confirmed ? 'Knockout mapping confirmed and locked.' : 'Manual knockout mapping saved.';
    if (confirmed) this.mappingConfirmed.emit(r); else this.mappingSaved.emit(r);
    this.notifyState();
  }

  // 17. RESET AND REFRESH
  clearMapping(): void { if (this.canEdit && window.confirm('Clear current selections?')) { this.restoreRows([]); this.notifyState(); } }
  restoreSavedMapping(): void { if (this.canEdit && window.confirm('Restore last saved mapping?')) { this.restoreRows(this.savedSnapshot); this.notifyState(); } }
  refresh(): void { if (!this.busy && !this.actionsBlocked && (!this.hasUnsavedChanges || window.confirm('Discard unsaved changes and refresh mapping?'))) this.load(); }

  // 18. UNSAVED CHANGES
  private signature(slots: KnockoutMappingSlotRequest[]): string { return JSON.stringify(slots.map(s => JSON.stringify([s.bracketMatchNumber,s.participantSide,s.groupId,s.qualificationRank])).sort()); }
  get hasUnsavedChanges(): boolean { return this.signature(this.currentSlots()) !== this.signature(this.savedSnapshot); }

  // 19. ERROR RECOVERY
  private handleError(error: unknown, forceRefresh: boolean): void {
    const status = error instanceof HttpErrorResponse ? error.status : -1;
    this.requiresRefresh = forceRefresh || ![400,401,403].includes(status);
    const detail = error instanceof HttpErrorResponse ? error.error?.message : error instanceof Error ? error.message : null;
    this.errorMessage = typeof detail === 'string' && detail.trim() ? detail : 'Knockout operation failed.';
    if (this.requiresRefresh) this.errorMessage += ' Refresh configuration before another mutation.';
    this.notifyState();
  }

  // 20. STATE NOTIFICATION
  private notifyState(): void {
    this.cdr.markForCheck();
    // Defer initial lifecycle outputs until the current change detection pass ends.
    queueMicrotask(() => {
      if (this.destroyed) return;
      this.busyStateChanged.emit(this.busy);
      this.dirtyStateChanged.emit(this.hasUnsavedChanges);
      this.verificationChanged.emit(!this.requiresRefresh && !this.isLoading && !!this.configuration);
    });
  }
}
