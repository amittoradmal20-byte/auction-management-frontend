import { Component, OnInit, OnDestroy, ChangeDetectorRef, DestroyRef, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, finalize, distinctUntilChanged, Subscription, throwIfEmpty } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KnockoutMappingResponse } from '../../../core/models/match-schedule/match-schedule-knockout.model';
import { PdfFileUtil } from '../../../shared/utils/pdf-file.util';
import { PdfShareUtil } from '../../../shared/utils/pdf-share.util';
import { PdfDownloadUtil } from '../../../shared/utils/pdf-download.util';

import { MatchScheduleService } from '../../../core/services/match-schedule';

import {
  MatchScheduleResponse,
  PlayoffFormat,
  MatchStage
} from '../../../core/models/match-schedule/match-schedule.model';

import {
  MatchScheduleFixtureResponse,
  MatchScheduleTeamDrawResponse
} from '../../../core/models/match-schedule/match-schedule-generation.model';

import { SecureImage } from '../../../shared/components/secure-image/secure-image';

import { FixturePreferenceManagement } from '../components/fixture-preference-management/fixture-preference-management';
import { ManualKnockoutMapping } from '../components/manual-knockout-mapping/manual-knockout-mapping';

@Component({
  selector: 'app-match-schedule-details',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SecureImage, ManualKnockoutMapping, FixturePreferenceManagement],
  templateUrl: './match-schedule-details.html',
  styleUrl: './match-schedule-details.scss'
})
export class MatchScheduleDetails implements OnInit, OnDestroy {

  // =====================================
  // 1. DEPENDENCIES
  // =====================================

  private readonly route = inject(ActivatedRoute);

  private readonly matchScheduleService =
    inject(MatchScheduleService);

  // =====================================
  // 2. COMPONENT STATE
  // =====================================

  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private scheduleLoad?: Subscription;
  private fixtureLoad?: Subscription;
  private pdfDownload?: Subscription;
  private pdfPreparation?: Subscription;
  private pdfDownloadRevision = 0;
  private destroyed = false;
  private scheduleRevision = 0;
  private nativeShareRevision = 0;
  knockoutMappingDirty = false;
  knockoutMappingBusy = false;
  knockoutConfigurationVerified = false;
  fixturePreferenceDirty = false;
  fixturePreferenceBusy = false;
  fixturePreferencesVerified = false;
  fixturesVerified = false;
  generationRefreshRequired = false;
  scheduleId = '';

  schedule: MatchScheduleResponse | null = null;

  tournamentName = '';

  get tournamentLogoUrl(): string | null {
    return this.schedule?.tournamentLogoUrl ?? null;
  }

  teamDraws: MatchScheduleTeamDrawResponse[] = [];

  fixtures: MatchScheduleFixtureResponse[] = [];

  loading = false;

  loadingTournament = false;

  loadingFixtures = false;

  generating = false;

  downloadingPdf = false;

  preparingPdf = false;
  sharingPdf = false;
  preparedPdf: File | null = null;
  shareErrorMessage = '';
  shareInfoMessage = '';
  private shareRevision = 0;

  get pdfShareBusy(): boolean {
    return this.preparingPdf || this.sharingPdf;
  }

  get canSharePreparedPdf(): boolean {
    return !!this.preparedPdf && !this.pdfShareBusy &&
      !this.downloadingPdf && PdfShareUtil.canShareFile(this.preparedPdf);
  }

  pdfErrorMessage = '';

  private selectedPdfTeamId = 'ALL';
  private selectedPdfMatchDate = 'ALL';

  get pdfTeamId(): string { return this.selectedPdfTeamId; }
  set pdfTeamId(value: string) {
    if (value !== this.selectedPdfTeamId) {
      this.cancelPdfOperations();
      this.selectedPdfTeamId = value;
      this.clearPreparedPdf();
    }
  }

  get pdfMatchDate(): string { return this.selectedPdfMatchDate; }
  set pdfMatchDate(value: string) {
    if (value !== this.selectedPdfMatchDate) {
      this.cancelPdfOperations();
      this.selectedPdfMatchDate = value;
      this.clearPreparedPdf();
    }
  }

  errorMessage = '';

  fixtureErrorMessage = '';

  generationErrorMessage = '';

  generationSuccessMessage = '';

  viewMode: 'table' | 'cards' = 'table';

  selectedDate = 'ALL';

  // =====================================
  // 3. PLAYOFF CONFIGURATION
  // =====================================

  private readonly playoffFormatLabels:
    Record<PlayoffFormat, string> = {

      NONE: 'No Playoffs',

      TOP_2_FINAL: 'Top 2 — Direct Final',

      TOP_3_PLAYOFF: 'Top 3 — Playoff',

      TOP_4_SEMIFINAL: 'Top 4 — Semifinals',

      TOP_4_PLAYOFF: 'Top 4 — IPL Style',

      SINGLE_ELIMINATION: 'Single Elimination'

    };

  private readonly playoffMatchCounts:
    Record<Exclude<PlayoffFormat, 'SINGLE_ELIMINATION'>, number> = {

      NONE: 0,

      TOP_2_FINAL: 1,

      TOP_3_PLAYOFF: 2,

      TOP_4_SEMIFINAL: 3,

      TOP_4_PLAYOFF: 4

    };

  private readonly matchStageLabels:
    Record<MatchStage, string> = {

      LEAGUE: 'League',

      ROUND_OF_32: 'Round of 32',

      ROUND_OF_16: 'Round of 16',

      QUARTERFINAL: 'Quarterfinal',

      SEMIFINAL: 'Semifinal',

      SEMIFINAL_1: 'Semifinal 1',

      SEMIFINAL_2: 'Semifinal 2',

      QUALIFIER_1: 'Qualifier 1',

      ELIMINATOR: 'Eliminator',

      QUALIFIER_2: 'Qualifier 2',

      FINAL: 'Grand Final'

    };

  // =====================================
  // 4. FIXTURE DATE FILTERS
  // =====================================

  get fixtureDates(): string[] {

    return [
      ...new Set(
        this.fixtures.flatMap(
          fixture => fixture.matchDate
            ? [fixture.matchDate]
            : []
        )
      )
    ].sort();

  }

  get filteredFixtures(): MatchScheduleFixtureResponse[] {

    return this.selectedDate === 'ALL'
      ? this.fixtures
      : this.fixtures.filter(fixture =>
          this.selectedDate === 'TBD'
            ? !fixture.matchDate
            : fixture.matchDate === this.selectedDate
        );

  }

  get hasUndatedFixtures(): boolean {

    return this.fixtures.some(
      fixture => !fixture.matchDate
    );

  }

  countForDate(date: string): number {

    return this.fixtures.filter(
      fixture => fixture.matchDate === date
    ).length;

  }

  // =====================================
  // 5. LEAGUE AND PLAYOFF FIXTURES
  // =====================================

  get leagueFixtures(): MatchScheduleFixtureResponse[] {

    return this.fixtures.filter(
      fixture => fixture.matchStage === 'LEAGUE'
    );

  }

  get playoffFixtures(): MatchScheduleFixtureResponse[] {

    return this.fixtures.filter(
      fixture => fixture.matchStage !== 'LEAGUE'
    );

  }

  get filteredLeagueFixtures(): MatchScheduleFixtureResponse[] {

    return this.filteredFixtures.filter(
      fixture => fixture.matchStage === 'LEAGUE'
    );

  }

  get filteredPlayoffFixtures(): MatchScheduleFixtureResponse[] {

    return this.filteredFixtures.filter(
      fixture => fixture.matchStage !== 'LEAGUE'
    );

  }

  get hasLeagueFixtures(): boolean {

    return this.leagueFixtures.length > 0;

  }

  get hasPlayoffFixtures(): boolean {

    return this.playoffFixtures.length > 0;

  }

  // =====================================
  // 6. MATCH STATISTICS
  // =====================================

  get totalTeams(): number {

    return this.teamDraws.length;

  }

  get totalLeagueMatches(): number {

    return this.leagueFixtures.length;

  }

  get totalPlayoffMatches(): number {

    return this.playoffFixtures.length;

  }

  get totalMatches(): number {

    return this.fixtures.length;

  }

  get qualifyingTeamCount(): number {

    return this.schedule?.qualifyingTeamCount ?? 0;

  }

  // =====================================
  // 7. PLAYOFF CONFIGURATION DETAILS
  // =====================================

  get playoffFormat(): PlayoffFormat {

    return this.schedule?.playoffFormat ?? 'NONE';

  }

  get playoffFormatLabel(): string {

    return this.playoffFormatLabels[this.playoffFormat]
      ?? this.playoffFormat;

  }

  get hasPlayoffConfiguration(): boolean {

    return this.playoffFormat !== 'NONE';

  }

  get expectedPlayoffMatches(): number {

    const format = this.playoffFormat;

    if (format === 'SINGLE_ELIMINATION') {
      const count = this.qualifyingTeamCount;

      return [2, 4, 8, 16, 32].includes(count)
        ? count - 1
        : 0;
    }

    return this.playoffMatchCounts[format] ?? 0;

  }

  get hasMissingPlayoffFixtures(): boolean {

    return !this.loading &&
      !this.loadingFixtures &&
      !this.fixtureErrorMessage &&
      this.hasPlayoffConfiguration &&
      this.hasLeagueFixtures &&
      this.totalPlayoffMatches < this.expectedPlayoffMatches;

  }

  get playoffConfigurationWarning(): string {

    if (!this.hasMissingPlayoffFixtures) {
      return '';
    }

    return `The configured playoff format requires ` +
      `${this.expectedPlayoffMatches} playoff matches, ` +
      `but only ${this.totalPlayoffMatches} have been generated. ` +
      `The match schedule requires regeneration.`;

  }

  // =====================================
  // 8. MATCH STAGE DISPLAY
  // =====================================

  getMatchStageLabel(stage: MatchStage): string {

    return this.matchStageLabels[stage]
      ?? stage;

  }

  isLeagueMatch(
    fixture: MatchScheduleFixtureResponse
  ): boolean {

    return fixture.matchStage === 'LEAGUE';

  }

  isPlayoffMatch(
    fixture: MatchScheduleFixtureResponse
  ): boolean {

    return fixture.matchStage !== 'LEAGUE';

  }

  isFinalMatch(
    fixture: MatchScheduleFixtureResponse
  ): boolean {

    return fixture.matchStage === 'FINAL';

  }

  getMatchStageClass(stage: MatchStage): string {

    switch (stage) {

      case 'LEAGUE':
        return 'stage-league';

      case 'SEMIFINAL':
      case 'SEMIFINAL_1':
      case 'SEMIFINAL_2':
        return 'stage-semifinal';

      case 'QUALIFIER_1':
      case 'QUALIFIER_2':
        return 'stage-qualifier';

      case 'ELIMINATOR':
        return 'stage-eliminator';

      case 'FINAL':
        return 'stage-final';

      default:
        return 'stage-default';

    }

  }

  // =====================================
  // 9. TEAM SOURCE DISPLAY
  // =====================================

  formatTeamSource(source: string | null): string {

    if (!source?.trim()) {
      return 'TBD';
    }

    const value = source.trim();

    const rankMatch = /^RANK_(\d+)$/.exec(value);

    if (rankMatch) {
      return `Rank ${rankMatch[1]}`;
    }

    const winnerMatch =
      /^WINNER_MATCH_(\d+)$/.exec(value);

    if (winnerMatch) {
      return `Winner of Match ${winnerMatch[1]}`;
    }

    const loserMatch =
      /^LOSER_MATCH_(\d+)$/.exec(value);

    if (loserMatch) {
      return `Loser of Match ${loserMatch[1]}`;
    }

    return value.replace(/_/g, ' ');

  }

  getHomeTeamDisplayName(
    fixture: MatchScheduleFixtureResponse
  ): string {

    return fixture.homeTeamName?.trim()
      || this.formatTeamSource(fixture.homeTeamSource);

  }

  getAwayTeamDisplayName(
    fixture: MatchScheduleFixtureResponse
  ): string {

    return fixture.awayTeamName?.trim()
      || this.formatTeamSource(fixture.awayTeamSource);

  }

  getHomeTeamShortName(
    fixture: MatchScheduleFixtureResponse
  ): string {

    return fixture.homeTeamShortName?.trim()
      || this.getHomeTeamDisplayName(fixture);

  }

  getAwayTeamShortName(
    fixture: MatchScheduleFixtureResponse
  ): string {

    return fixture.awayTeamShortName?.trim()
      || this.getAwayTeamDisplayName(fixture);

  }

  isHomeTeamPlaceholder(
    fixture: MatchScheduleFixtureResponse
  ): boolean {

    return !fixture.homeTeamName?.trim();

  }

  isAwayTeamPlaceholder(
    fixture: MatchScheduleFixtureResponse
  ): boolean {

    return !fixture.awayTeamName?.trim();

  }

  // =====================================
  // 10. TEAM DISTRIBUTION
  // =====================================

  get teamDistribution() {

    const league = this.leagueFixtures;

    return this.teamDraws.map(team => {

      const matches = league.filter(fixture =>

        fixture.homeTournamentTeamId === team.tournamentTeamId ||

        fixture.awayTournamentTeamId === team.tournamentTeamId

      );

      return {

        id: team.id,

        name: team.teamName,

        total: matches.length,

        daily: this.fixtureDates.map(date =>

          matches.filter(
            fixture => fixture.matchDate === date
          ).length

        )

      };

    });

  }

  // =====================================
  // 11. SKIPPED PAIRINGS
  // =====================================

  get skippedPairings() {

    if (
      this.schedule?.leagueFormat !== 'PARTIAL_ROUND_ROBIN' ||
      !this.leagueFixtures.length
    ) {
      return [];
    }

    const played = new Set(

      this.leagueFixtures.map(fixture => [

        fixture.homeTournamentTeamId,

        fixture.awayTournamentTeamId

      ].sort().join('|'))

    );

    return this.teamDraws.flatMap((a, i) =>

      this.teamDraws.slice(i + 1)

        .filter(b =>

          !played.has([

            a.tournamentTeamId,

            b.tournamentTeamId

          ].sort().join('|'))

        )

        .map(b => ({

          id: `${a.id}-${b.id}`,

          home: a.teamName,

          away: b.teamName

        }))

    );

  }

  get equalLeagueMatches(): boolean {

    const counts = this.teamDistribution;

    return counts.length > 0 &&

      this.leagueFixtures.length > 0 &&

      counts.every(
        team => team.total === counts[0].total
      );

  }

  // =====================================
  // 12. INITIALIZATION
  // =====================================

  ngOnInit(): void {

    this.route.paramMap.pipe(
      distinctUntilChanged((a, b) => a.get('id') === b.get('id')),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(params => {
      this.scheduleRevision++;
      this.cancelPdfOperations();
      this.scheduleId = params.get('id') ?? '';
      this.scheduleLoad?.unsubscribe();
      this.fixtureLoad?.unsubscribe();
      this.generating = false;
      this.loading = this.loadingTournament = this.loadingFixtures = false;
      this.errorMessage = this.fixtureErrorMessage = '';
      this.tournamentName = '';
      this.selectedDate = 'ALL';
      this.resetPdfFilters();
      this.schedule = null;
      this.teamDraws = [];
      this.fixtures = [];
      this.knockoutMappingDirty = this.knockoutMappingBusy = false;
      this.knockoutConfigurationVerified = false;
      this.fixturePreferenceDirty = this.fixturePreferenceBusy = false;
      this.fixturePreferencesVerified = this.fixturesVerified = false;
      this.generationRefreshRequired = false;
      this.generationErrorMessage = this.generationSuccessMessage = '';
      if (!this.scheduleId) {
        this.errorMessage = 'Invalid Match Schedule ID.';
        return;
      }
      this.loadSchedule(this.scheduleId);
    });
  }

  // =====================================
  // 13. LOAD MATCH SCHEDULE
  // =====================================

  loadSchedule(scheduleId: string): void {

    if (this.destroyed || !scheduleId || scheduleId !== this.scheduleId || this.knockoutMappingDirty || this.knockoutMappingBusy || this.fixturePreferenceDirty || this.fixturePreferenceBusy || this.generating) {
      return;
    }

    this.scheduleLoad?.unsubscribe();
    this.fixtureLoad?.unsubscribe();
    this.knockoutConfigurationVerified = false;
    this.fixturePreferencesVerified = this.fixturesVerified = false;
    this.cancelPdfOperations();
    this.loadingFixtures = false;
    this.loading = true;

    this.errorMessage = '';

    this.scheduleLoad = this.matchScheduleService
      .getScheduleById(scheduleId)
      .pipe(throwIfEmpty(), takeUntilDestroyed(this.destroyRef))
      .subscribe({

        next: response => {

          if (!response || response.id !== scheduleId) {
            this.loading = false;
            this.errorMessage = 'Unexpected schedule response. Please retry.';
            this.cdr.markForCheck();
            return;
          }
          this.generationRefreshRequired = false;
          this.schedule = response;

          this.loading = false;

          this.tournamentName = response.tournamentName?.trim() || 'N/A';

          this.loadGeneratedData(scheduleId);

        },

        error: error => {

          console.error(
            'Failed to load schedule:',
            error
          );

          this.errorMessage =
            'Unable to load Match Schedule details. Please try again.';

          this.loading = false;

        }

      });

  }

  // =====================================
  // 14. LOAD GENERATED DATA
  // =====================================

  loadGeneratedData(scheduleId: string): void {

    if (this.destroyed || !scheduleId || scheduleId !== this.scheduleId || this.fixturePreferenceBusy || this.fixturePreferenceDirty || this.knockoutMappingBusy || this.knockoutMappingDirty || this.generating) return;
    this.fixturesVerified = false;
    this.cancelPdfOperations();

    this.fixtureLoad?.unsubscribe();
    this.loadingFixtures = true;

    this.fixtureErrorMessage = '';

    this.teamDraws = [];

    this.fixtures = [];

    this.selectedDate = 'ALL';
    this.resetPdfFilters();

    this.fixtureLoad = forkJoin({

      teamDraws:
        this.matchScheduleService.getTeamDraws(scheduleId),

      fixtures:
        this.matchScheduleService.getFixtures(scheduleId)

    }).pipe(throwIfEmpty(), takeUntilDestroyed(this.destroyRef)).subscribe({

      next: response => {

          if (!Array.isArray(response.teamDraws) || !Array.isArray(response.fixtures)) {
            this.fixtureErrorMessage = 'Unexpected generated data response. Please retry.';
            this.loadingFixtures = false;
            this.cdr.markForCheck();
            return;
          }
        this.teamDraws = [...response.teamDraws]

          .sort(
            (a, b) => a.randomNumber - b.randomNumber
          );

        this.fixtures = [...response.fixtures]

          .sort(
            (a, b) => a.matchNumber - b.matchNumber
          );

          this.fixturesVerified = true;
        this.loadingFixtures = false;

      },

      error: error => {

        console.error(
          'Failed to load generated data:',
          error
        );

        this.fixtureErrorMessage =
          'Unable to load team draws and match fixtures.';

        this.loadingFixtures = false;

      }

    });

  }

  // =====================================
  // 15. GENERATE FIXTURES
  // =====================================

  generateFixtures(): void {

    if (!this.schedule || !this.canGenerateFixtures) return;

    const scheduleId = this.schedule.id;

    this.generating = true;

    this.generationErrorMessage = '';

    this.generationSuccessMessage = '';

    this.matchScheduleService
      .generateSchedule(scheduleId)
      .pipe(throwIfEmpty(), takeUntilDestroyed(this.destroyRef))
      .subscribe({

        next: response => {

          this.generating = false;
          if (scheduleId !== this.scheduleId) return;

          this.generationSuccessMessage =

            `${response.totalMatches} match fixtures generated successfully. ` +

            `League matches: ${response.totalLeagueMatches}. ` +

            `Playoff matches: ${response.totalPlayoffMatches}.`;

          this.loadSchedule(scheduleId);

        },

        error: (error: HttpErrorResponse) => {

          this.generating = false;
          if (scheduleId !== this.scheduleId) return;
          this.generationRefreshRequired = !(error instanceof HttpErrorResponse) || error.status === 0 || error.status === 409 || error.status >= 500 || (error.status >= 200 && error.status < 300);

          console.error(
            'Failed to generate fixtures:',
            error
          );

          this.generationErrorMessage =

            typeof error.error?.message === 'string'

              ? error.error.message

              : 'Unable to generate fixtures. Please verify tournament teams and scheduling configuration.';

        }

      });

  }

  // =====================================
  // 16. DOWNLOAD COMPLETE SCHEDULE PDF
  // =====================================

  get pdfReportLabel(): string {
    if (this.pdfTeamId !== 'ALL') {
      return this.pdfMatchDate !== 'ALL'
        ? 'Team and Date-wise Schedule' : 'Team-wise Schedule';
    }
    return this.pdfMatchDate !== 'ALL'
      ? 'Date-wise Schedule' : 'Complete Tournament Schedule';
  }

  resetPdfFilters(): void {
    this.clearPreparedPdf();
    this.pdfTeamId = 'ALL';
    this.pdfMatchDate = 'ALL';
    this.pdfErrorMessage = '';
  }

  get canDownloadPdf(): boolean {
    return !!this.schedule &&
      !this.loading &&
      !this.loadingFixtures &&
      !this.generating &&
      !this.knockoutMappingBusy &&
      !this.knockoutMappingDirty &&
      !this.fixturePreferenceBusy && !this.fixturePreferenceDirty &&
      !this.downloadingPdf &&
      !this.pdfShareBusy &&
      !this.preparedPdf &&
      !this.errorMessage &&
      !this.fixtureErrorMessage &&
      this.fixtures.length > 0;
  }

  downloadSchedulePdf(): void {

    if (!this.schedule || !this.canDownloadPdf) {
      return;
    }

    const scheduleId = this.schedule.id;
    const teamId = this.pdfTeamId === 'ALL' ? undefined : this.pdfTeamId;
    const matchDate = this.pdfMatchDate === 'ALL' ? undefined : this.pdfMatchDate;
    const team = this.teamDraws.find(draw => draw.tournamentTeamId === teamId);

    if ((teamId && !team) || (matchDate && !this.fixtureDates.includes(matchDate))) {
      this.pdfErrorMessage = 'Please select a valid team and match date.';
      return;
    }

    const fallbackFileName = [
      this.schedule.name || 'match-schedule',
      'schedule',
      team?.teamName,
      matchDate
    ].filter(Boolean).join('-') + '.pdf';

    const revision = ++this.pdfDownloadRevision;
    const isCurrent = () => !this.destroyed && scheduleId === this.scheduleId &&
      revision === this.pdfDownloadRevision;
    this.downloadingPdf = true;
    this.pdfErrorMessage = '';

    this.pdfDownload = this.matchScheduleService.downloadSchedulePdf(scheduleId, teamId, matchDate)
      .pipe(throwIfEmpty(), takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (isCurrent()) this.downloadingPdf = false;
      }))
      .subscribe({
        next: response => {
          if (!isCurrent()) return;
          try {
            PdfDownloadUtil.download(response, fallbackFileName);
          } catch (error) {
            this.pdfErrorMessage = error instanceof Error
              ? error.message
              : 'Unable to download the match schedule PDF.';
          }
        },
        error: (error: HttpErrorResponse) => {
          if (!isCurrent()) return;
          this.pdfErrorMessage = 'Unable to download the match schedule PDF. Please try again.';
          if (error.error instanceof Blob) {
            void error.error.text().then(text => {
              const body = JSON.parse(text);
              if (isCurrent() && typeof body?.message === 'string' && body.message.trim()) {
                this.pdfErrorMessage = body.message;
              }
            }).catch(() => { /* Retain the fallback message. */ });
          } else if (typeof error.error?.message === 'string') {
            this.pdfErrorMessage = error.error.message;
          }
        }
      });
  }

  // =====================================
  // 17. PREPARE AND SHARE SCHEDULE PDF
  // =====================================

  clearPreparedPdf(): void {
    this.shareRevision++;
    this.preparedPdf = null;
    this.shareErrorMessage = '';
    this.shareInfoMessage = '';
  }

  prepareSchedulePdf(): void {
    if (!this.schedule || !this.canDownloadPdf) return;

    const scheduleId = this.schedule.id;
    const teamId = this.pdfTeamId === 'ALL' ? undefined : this.pdfTeamId;
    const matchDate = this.pdfMatchDate === 'ALL' ? undefined : this.pdfMatchDate;
    const team = this.teamDraws.find(draw => draw.tournamentTeamId === teamId);

    this.clearPreparedPdf();
    if ((teamId && !team) || (matchDate && !this.fixtureDates.includes(matchDate))) {
      this.shareErrorMessage = 'Please select a valid team and match date.';
      return;
    }

    const fallbackFileName = [this.schedule.name || 'match-schedule',
      'schedule', team?.teamName, matchDate].filter(Boolean).join('-') + '.pdf';
    const revision = this.shareRevision;
    this.preparingPdf = true;

    this.pdfPreparation = this.matchScheduleService.downloadSchedulePdf(scheduleId, teamId, matchDate)
      .pipe(throwIfEmpty(), takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (!this.destroyed && revision === this.shareRevision) this.preparingPdf = false;
      }))
      .subscribe({
        next: response => {
          if (this.destroyed || revision !== this.shareRevision) return;
          try {
            this.preparedPdf = PdfFileUtil.createFile(response, fallbackFileName);
            if (!PdfShareUtil.canShareFile(this.preparedPdf)) {
              this.shareInfoMessage = 'Direct file sharing is unavailable. Download the PDF and attach it manually.';
            }
          } catch (error) {
            this.shareErrorMessage = error instanceof Error ? error.message : 'Unable to prepare PDF.';
          }
        },
        error: () => {
          if (!this.destroyed && revision === this.shareRevision) {
            this.shareErrorMessage = 'Unable to prepare the match schedule PDF. Please try again.';
          }
        }
      });
  }

  async sharePreparedPdf(): Promise<void> {
    const file = this.preparedPdf;
    if (!file || !this.canSharePreparedPdf) return;
    const revision = this.shareRevision;
    const nativeShareRevision = ++this.nativeShareRevision;
    this.sharingPdf = true;
    this.shareErrorMessage = '';
    this.shareInfoMessage = '';
    try {
      // Call directly from the Share Now click, before any asynchronous work.
      const result = await PdfShareUtil.shareFile(file, 'Match Schedule',
        'Please find the attached cricket match schedule.');
      if (this.destroyed || revision !== this.shareRevision) return;
      if (result === 'SHARED') {
        this.clearPreparedPdf();
        this.shareInfoMessage = 'PDF handed to the device sharing service.';
      } else if (result === 'UNSUPPORTED') {
        this.shareInfoMessage = 'Direct file sharing is unavailable. Please download the PDF.';
      }
    } catch {
      if (!this.destroyed && revision === this.shareRevision) {
        this.shareErrorMessage = 'Unable to share the PDF. Try again or download it instead.';
      }
    } finally {
      if (!this.destroyed && nativeShareRevision === this.nativeShareRevision) this.sharingPdf = false;
    }
  }

  downloadPreparedPdf(): void {
    if (!this.preparedPdf || this.pdfShareBusy || this.downloadingPdf) return;
    try {
      PdfDownloadUtil.downloadFile(this.preparedPdf);
      this.shareErrorMessage = '';
    } catch (error) {
      this.shareErrorMessage = error instanceof Error ? error.message : 'Unable to download PDF.';
    }
  }

  // =====================================
  // 18. FORMAT TIME
  // =====================================

  formatTime(time: string | null): string {

    return time ? time.substring(0, 5) : '-';

  }


  // =====================================
  // 19. KNOCKOUT MAPPING VISIBILITY AND PERMISSIONS
  // =====================================

  get isKnockoutMappingRequired(): boolean {
    return this.schedule?.competitionFormat === 'GROUP_BASED_LEAGUE' &&
      this.schedule.playoffFormat === 'SINGLE_ELIMINATION';
  }

  get showManualKnockoutMapping(): boolean {
    return this.isKnockoutMappingRequired && this.schedule?.knockoutConfig?.mappingMethod === 'MANUAL';
  }

  get knockoutActionsBlocked(): boolean {
    return this.loading || this.loadingFixtures || this.generating || this.downloadingPdf ||
      this.pdfShareBusy || !!this.preparedPdf || !!this.errorMessage ||
      this.fixturePreferenceBusy || this.fixturePreferenceDirty;
  }

  // Verified league results are not yet available from the backend.
  get leagueCompletionVerified(): boolean { return false; }

  get isKnockoutMappingLocked(): boolean {
    return this.schedule?.knockoutConfig?.mappingStatus === 'LOCKED';
  }

  // =====================================
  // 20. KNOCKOUT MAPPING EVENT HANDLERS
  // =====================================

  onKnockoutMappingLoaded(response: KnockoutMappingResponse): void {
    this.synchronizeKnockoutMapping(response);
  }

  onKnockoutMappingSaved(response: KnockoutMappingResponse): void {
    this.synchronizeKnockoutMapping(response);
  }

  onKnockoutMappingConfirmed(response: KnockoutMappingResponse): void {
    this.synchronizeKnockoutMapping(response);
    const revision = this.scheduleRevision;
    // Reload only after the child's deferred busy/dirty notifications settle.
    queueMicrotask(() => queueMicrotask(() => {
      if (!this.destroyed && revision === this.scheduleRevision &&
          this.scheduleId === response.matchScheduleId && !this.knockoutMappingBusy && !this.knockoutMappingDirty && !this.fixturePreferenceBusy && !this.fixturePreferenceDirty) {
        this.loadSchedule(this.scheduleId);
      }
    }));
  }

  private synchronizeKnockoutMapping(response: KnockoutMappingResponse): void {
    if (this.destroyed) return;
    const current = this.schedule;
    const config = current?.knockoutConfig;
    if (!current || !config || response.matchScheduleId !== current.id ||
        response.configuration.id !== config.id || response.configuration.mappingMethod !== 'MANUAL' ||
        response.configuration.mappingTiming !== config.mappingTiming ||
        response.configuration.avoidSameGroupInFirstRound !== config.avoidSameGroupInFirstRound ||
        !Number.isSafeInteger(response.configuration.version) || response.configuration.version < config.version ||
        response.preview !== false) {
      this.knockoutConfigurationVerified = false;
      this.cdr.markForCheck();
      return;
    }
    this.schedule = { ...current, knockoutConfig: { ...response.configuration } };
    this.clearPreparedPdf();
    this.cdr.markForCheck();
  }

  onKnockoutDirtyStateChanged(value: boolean): void {
    if (this.destroyed) return;
    this.knockoutMappingDirty = value;
    this.cdr.markForCheck();
  }

  onKnockoutBusyStateChanged(value: boolean): void {
    if (this.destroyed) return;
    this.knockoutMappingBusy = value;
    this.cdr.markForCheck();
  }

  onKnockoutVerificationChanged(value: boolean): void {
    if (this.destroyed) return;
    this.knockoutConfigurationVerified = value;
    this.cdr.markForCheck();
  }

  // =====================================
  // 21. FIXTURE GENERATION PROTECTION
  // =====================================

  get knockoutGenerationBlockedReason(): string {
    if (this.generationRefreshRequired) return 'Refresh schedule details before retrying generation.';
    if (this.knockoutMappingBusy || this.knockoutMappingDirty) return 'Complete or restore knockout mapping changes first.';
    if (!this.isKnockoutMappingRequired) return '';
    const config = this.schedule?.knockoutConfig;
    if (!config || !['MANUAL', 'RANDOM'].includes(config.mappingMethod) ||
        !['BEFORE_LEAGUE', 'AFTER_LEAGUE'].includes(config.mappingTiming) ||
        !['PENDING', 'DRAFT', 'LOCKED'].includes(config.mappingStatus) ||
        !Number.isSafeInteger(config.version) || config.version < 0) return 'Invalid knockout configuration. Refresh schedule details.';
    if (config.mappingMethod === 'MANUAL' && !this.knockoutConfigurationVerified) return 'Verify knockout mapping before generating fixtures.';
    if (config.mappingTiming === 'BEFORE_LEAGUE' &&
        (config.mappingStatus !== 'LOCKED' || !this.knockoutConfigurationVerified)) return 'Confirm and verify the knockout mapping before generating fixtures.';
    return '';
  }

  get canGenerateWithKnockoutMapping(): boolean { return !this.knockoutGenerationBlockedReason; }

  get fixturePreferenceActionsBlocked(): boolean {
    return this.loading || this.loadingFixtures || this.generating || this.downloadingPdf ||
      this.pdfShareBusy || !!this.preparedPdf || !!this.errorMessage || !!this.fixtureErrorMessage ||
      this.generationRefreshRequired || this.knockoutMappingBusy || this.knockoutMappingDirty;
  }

  // Defer child lifecycle notifications to avoid changing checked parent bindings.
  private deferPreferenceState(update: () => void): void {
    const revision = this.scheduleRevision;
    queueMicrotask(() => {
      if (this.destroyed || revision !== this.scheduleRevision) return;
      update();
      this.cdr.markForCheck();
    });
  }

  onFixturePreferenceDirtyChanged(value: boolean): void {
    this.deferPreferenceState(() => this.fixturePreferenceDirty = value);
  }

  onFixturePreferenceBusyChanged(value: boolean): void {
    this.deferPreferenceState(() => this.fixturePreferenceBusy = value);
  }

  onFixturePreferenceVerificationChanged(value: boolean): void {
    this.deferPreferenceState(() => this.fixturePreferencesVerified = value);
  }

  onFixturePreferencesChanged(): void {
    this.deferPreferenceState(() => this.clearPreparedPdf());
  }

  get fixturePreferenceGenerationBlockedReason(): string {
    if (this.schedule?.competitionFormat !== 'GROUP_BASED_LEAGUE') return '';
    if (this.fixturePreferenceBusy || this.fixturePreferenceDirty) return 'Complete or discard fixture preference changes first.';
    if (!this.fixturePreferencesVerified) return 'Verify saved fixture preferences before generating fixtures.';
    return '';
  }

  get generationBlockedReason(): string {
    return this.knockoutGenerationBlockedReason || this.fixturePreferenceGenerationBlockedReason;
  }

  get canGenerateFixtures(): boolean {
    return !!this.schedule && this.schedule.status === 'DRAFT' &&
      (this.schedule.totalMatches ?? 0) === 0 && this.fixtures.length === 0 &&
      !this.fixtureErrorMessage && this.fixturesVerified && !this.knockoutActionsBlocked && !this.generationBlockedReason;
  }

  // =====================================
  // 22. UNSAVED CHANGES AND NAVIGATION PROTECTION
  // =====================================

  get hasUnsavedChanges(): boolean { return this.knockoutMappingDirty || this.fixturePreferenceDirty; }

  canDeactivate(): boolean {
    if (this.generating || this.knockoutMappingBusy || this.fixturePreferenceBusy) return false;
    return !this.hasUnsavedChanges || window.confirm('Discard unsaved schedule configuration changes?');
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges || this.knockoutMappingBusy || this.fixturePreferenceBusy || this.generating) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  private cancelPdfOperations(): void {
    this.pdfDownloadRevision++;
    this.nativeShareRevision++;
    this.clearPreparedPdf();
    this.pdfDownload?.unsubscribe();
    this.pdfPreparation?.unsubscribe();
    this.downloadingPdf = false;
    this.preparingPdf = false;
    this.sharingPdf = false;
    this.pdfErrorMessage = '';
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.scheduleRevision++;
    this.scheduleLoad?.unsubscribe();
    this.fixtureLoad?.unsubscribe();
    this.cancelPdfOperations();
  }
}
