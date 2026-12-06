import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpParams,
  HttpResponse
} from '@angular/common/http';

import { Observable, defer, map, throwError, throwIfEmpty } from 'rxjs';

import { SafeIntegerUtil } from '../../shared/utils/safe-integer.util';

import { API_CONFIG } from '../config/api.config';

import {
  MatchScheduleResponse
} from '../models/match-schedule/match-schedule.model';

import {
  MatchScheduleCreateRequest
} from '../models/match-schedule/match-schedule-create-request.model';

import {
  MatchScheduleFixtureResponse,
  MatchScheduleTeamDrawResponse,
  MatchScheduleGenerationResponse
} from '../models/match-schedule/match-schedule-generation.model';

import {
  MatchSchedulePreviewResponse
} from '../models/match-schedule/match-schedule-preview.model';

import { MatchScheduleKnockoutConfigResponse } from '../models/match-schedule/match-schedule-configuration.model';
import {
  KnockoutQualificationResponse,
  KnockoutMappingResponse,
  KnockoutManualMappingRequest,
  KnockoutMappingConfirmRequest
} from '../models/match-schedule/match-schedule-knockout.model';

@Injectable({
  providedIn: 'root'
})
export class MatchScheduleService {

  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${API_CONFIG.BASE_URL}/match-schedules`;

  // =====================================
  // 1. GET SCHEDULE BY ID
  // =====================================

  getScheduleById(
    scheduleId: string
  ): Observable<MatchScheduleResponse> {

    return this.http.get<MatchScheduleResponse>(
      `${this.apiUrl}/${scheduleId}`
    );
  }

  // =====================================
  // 2. GET SCHEDULES BY TOURNAMENT
  // =====================================

  getSchedulesByTournament(
    tournamentId: string
  ): Observable<MatchScheduleResponse[]> {

    return this.http.get<MatchScheduleResponse[]>(
      `${this.apiUrl}/tournament/${tournamentId}`
    );
  }

  // =====================================
  // 3. CREATE MATCH SCHEDULE
  // =====================================

  createSchedule(
    request: MatchScheduleCreateRequest
  ): Observable<MatchScheduleResponse> {

    const error = this.validateRequest(request, true);
    if (error) {
      return throwError(() => new Error(error));
    }

    // Capture a detached snapshot before the HTTP subscription.
    const snapshot = structuredClone(request);

    return defer(() => this.http.post<MatchScheduleResponse>(
      this.apiUrl,
      snapshot
    )).pipe(
      throwIfEmpty(() => new Error('Empty creation response. Verify existing schedules.')),
      map(response => {
        if (!this.matchesCreationResponse(response, snapshot)) {
          throw new Error('Unexpected creation response. Verify existing schedules before retrying.');
        }
        return response;
      })
    );
  }

  // =====================================
  // 4. GENERATE MATCH FIXTURES
  // =====================================

  generateSchedule(
    scheduleId: string
  ): Observable<MatchScheduleGenerationResponse> {

    return this.http.post<MatchScheduleGenerationResponse>(
      `${this.apiUrl}/${scheduleId}/generate`,
      {}
    );
  }

  // =====================================
  // 5. GET GENERATED TEAM DRAWS
  // =====================================

  getTeamDraws(
    scheduleId: string
  ): Observable<MatchScheduleTeamDrawResponse[]> {

    return this.http.get<MatchScheduleTeamDrawResponse[]>(
      `${this.apiUrl}/${scheduleId}/team-draws`
    );
  }

  // =====================================
  // 6. GET GENERATED MATCH FIXTURES
  // =====================================

  getFixtures(
    scheduleId: string
  ): Observable<MatchScheduleFixtureResponse[]> {

    return this.http.get<MatchScheduleFixtureResponse[]>(
      `${this.apiUrl}/${scheduleId}/fixtures`
    );
  }

  // =====================================
  // 7. DOWNLOAD MATCH SCHEDULE PDF
  // =====================================

  downloadSchedulePdf(
    scheduleId: string,
    tournamentTeamId?: string,
    matchDate?: string
  ): Observable<HttpResponse<Blob>> {

    let params = new HttpParams();

    // Optional tournament team filter
    if (tournamentTeamId?.trim()) {
      params = params.set(
        'tournamentTeamId',
        tournamentTeamId.trim()
      );
    }

    // Optional match date filter
    if (matchDate?.trim()) {
      params = params.set(
        'matchDate',
        matchDate.trim()
      );
    }

    return this.http.get(
      `${this.apiUrl}/${scheduleId}/pdf`,
      {
        params,
        responseType: 'blob',
        observe: 'response'
      }
    );
  }

  // =====================================
  // 8. SMART MATCH SCHEDULE PREVIEW
  // =====================================

  previewSchedule(
    request: MatchScheduleCreateRequest
  ): Observable<MatchSchedulePreviewResponse> {

    const error = this.validateRequest(request, false);
    if (error) {
      return throwError(() => new Error(error));
    }

    const snapshot = structuredClone(request);

    return defer(() => this.http.post<MatchSchedulePreviewResponse>(
      `${this.apiUrl}/preview`,
      snapshot
    )).pipe(
      throwIfEmpty(() => new Error('Empty schedule preview response.')),
      map(response => {
        if (!response || typeof response !== 'object' ||
            typeof response.previewSuccessful !== 'boolean') {
          throw new Error('Invalid schedule preview response.');
        }
        return response;
      })
    );
  }
  // =====================================
  // 9. DELETE MATCH SCHEDULE
  // =====================================

  deleteSchedule(scheduleId: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${scheduleId}`
    );
  }

  // =====================================
  // 10. GROUP CONFIGURATION VERSION VALIDATION
  // =====================================

  private validateGroupConfigurationVersion(
    request: MatchScheduleCreateRequest,
    creating: boolean
  ): string | null {

    if (request.competitionFormat !== 'GROUP_BASED_LEAGUE') {
      return null;
    }

    if (typeof request.groupConfigurationId !== 'string' ||
        !request.groupConfigurationId.trim()) {
      return 'Group configuration ID is required.';
    }

    const version = request.groupConfigurationVersion;

    if (!SafeIntegerUtil.isValidVersion(version) ||
        (creating && !SafeIntegerUtil.isValidVersion(version + 1))) {
      return 'Group configuration version must be a non-negative safe integer with room for the locking update.';
    }

    return null;
  }

  // =====================================
  // 11. REQUEST VALIDATION
  // =====================================

  private validateRequest(
    request: MatchScheduleCreateRequest,
    creating: boolean
  ): string | null {
    if (!request || typeof request !== 'object') {
      return 'Schedule request is required.';
    }

    if (typeof request.tournamentId !== 'string' || !request.tournamentId.trim() ||
        typeof request.name !== 'string' || !request.name.trim()) {
      return 'Tournament ID and schedule name are required.';
    }

    if (request.competitionFormat !== undefined &&
        request.competitionFormat !== 'STANDARD_LEAGUE' &&
        request.competitionFormat !== 'GROUP_BASED_LEAGUE') {
      return 'Unsupported competition format.';
    }

    if (request.randomSeed != null &&
        !SafeIntegerUtil.isValidRandomSeed(request.randomSeed)) {
      return 'Random seed must be a safe integer.';
    }

    return this.validateGroupConfigurationVersion(request, creating);
  }

  // =====================================
  // 12. CREATION RESPONSE VALIDATION
  // =====================================

  private matchesCreationResponse(
    response: MatchScheduleResponse,
    request: MatchScheduleCreateRequest
  ): boolean {
    const format = request.competitionFormat ?? 'STANDARD_LEAGUE';

    if (!response || typeof response.id !== 'string' || !response.id.trim() ||
        response.tournamentId !== request.tournamentId ||
        response.name !== request.name || response.status !== 'DRAFT' ||
        response.competitionFormat !== format ||
        response.leagueFormat !== request.leagueFormat ||
        response.playoffFormat !== request.playoffFormat ||
        response.schedulingType !== request.schedulingType) {
      return false;
    }

    // An explicit seed must round-trip exactly. When omitted, the backend
    // currently generates a Java Long that may exceed JS safe integer range.
    // Do not reject a committed schedule solely for that generated value.
    if (request.randomSeed != null && response.randomSeed !== request.randomSeed) {
      return false;
    }

    if (format === 'GROUP_BASED_LEAGUE') {
      const version = request.groupConfigurationVersion;
      // The UI selects READY configurations; creation locks and flushes them.
      return SafeIntegerUtil.isValidVersion(version) &&
        response.groupConfigurationId === request.groupConfigurationId &&
        response.groupConfigurationVersion === version + 1;
    }

    return response.groupConfigurationId == null &&
      response.groupConfigurationVersion == null;
  }

  // =====================================
  // 13. GET KNOCKOUT CONFIGURATION
  // =====================================
  getKnockoutConfiguration(scheduleId: string): Observable<MatchScheduleKnockoutConfigResponse> {
    return this.knockoutRequest(scheduleId, url =>
      this.http.get<MatchScheduleKnockoutConfigResponse>(`${url}/configuration`),
      response => this.validKnockoutConfiguration(response));
  }

  // =====================================
  // 14. GET KNOCKOUT QUALIFIERS
  // =====================================
  getKnockoutQualifiers(scheduleId: string): Observable<KnockoutQualificationResponse> {
    return this.knockoutRequest(scheduleId, url =>
      this.http.get<KnockoutQualificationResponse>(`${url}/qualifiers`), response => {
        if (!response || response.matchScheduleId !== scheduleId ||
            !this.nonBlank(response.groupConfigurationId) ||
            !SafeIntegerUtil.isValidVersion(response.groupConfigurationVersion) ||
            !SafeIntegerUtil.isValidVersion(response.version) ||
            !this.supportedCount(response.totalQualifiers) ||
            !Number.isSafeInteger(response.qualifiersPerGroup) || response.qualifiersPerGroup < 1 ||
            !Array.isArray(response.qualificationSlots) ||
            response.qualificationSlots.length !== response.totalQualifiers) return false;
        const groups = new Map<string, Set<number>>();
        for (const slot of response.qualificationSlots) {
          if (!slot || !this.nonBlank(slot.groupId) || !this.nonBlank(slot.groupName) ||
              !Number.isSafeInteger(slot.qualificationRank) || slot.qualificationRank < 1 ||
              slot.qualificationRank > response.qualifiersPerGroup) return false;
          const ranks = groups.get(slot.groupId) ?? new Set<number>();
          if (ranks.has(slot.qualificationRank)) return false;
          ranks.add(slot.qualificationRank);
          groups.set(slot.groupId, ranks);
        }
        return groups.size >= 2 && [...groups.values()].every(ranks => ranks.size === response.qualifiersPerGroup);
      });
  }

  // =====================================
  // 15. GET KNOCKOUT MAPPINGS
  // =====================================
  getKnockoutMappings(scheduleId: string): Observable<KnockoutMappingResponse> {
    return this.knockoutRequest(scheduleId, url =>
      this.http.get<KnockoutMappingResponse>(`${url}/mappings`),
      response => this.validMappingResponse(response, scheduleId));
  }

  // =====================================
  // 16. SAVE MANUAL KNOCKOUT MAPPING
  // =====================================
  saveManualKnockoutMapping(scheduleId: string, request: KnockoutManualMappingRequest): Observable<KnockoutMappingResponse> {
    if (!request || !this.validMutationVersion(request.expectedVersion) ||
        !Array.isArray(request.mappings) || !this.validSlots(request.mappings, request.mappings.length)) {
      return throwError(() => new Error('Invalid manual knockout mapping request.'));
    }
    const snapshot = { expectedVersion: request.expectedVersion, mappings: request.mappings.map(slot => ({
      groupId: slot.groupId, qualificationRank: slot.qualificationRank,
      bracketMatchNumber: slot.bracketMatchNumber, participantSide: slot.participantSide
    })) };
    return this.knockoutRequest(scheduleId, url =>
      this.http.put<KnockoutMappingResponse>(`${url}/mappings/manual`, snapshot), response =>
      this.validMappingResponse(response, scheduleId) && response.mappingMethod === 'MANUAL' &&
      response.configuration.mappingStatus === 'DRAFT' && response.configuration.version === snapshot.expectedVersion + 1 &&
      response.totalQualifiers === snapshot.mappings.length &&
      this.slotSignature(snapshot.mappings) === this.slotSignature(response.mappings.map(slot => ({
        ...slot.qualificationSlot, bracketMatchNumber: slot.bracketMatchNumber, participantSide: slot.participantSide
      }))));
  }

  // =====================================
  // 17. CONFIRM KNOCKOUT MAPPING
  // =====================================
  confirmKnockoutMapping(scheduleId: string, request: KnockoutMappingConfirmRequest): Observable<KnockoutMappingResponse> {
    if (!request || !this.validMutationVersion(request.expectedVersion)) {
      return throwError(() => new Error('Invalid knockout confirmation version.'));
    }
    const snapshot = { expectedVersion: request.expectedVersion };
    return this.knockoutRequest(scheduleId, url =>
      this.http.post<KnockoutMappingResponse>(`${url}/mappings/confirm`, snapshot), response =>
      this.validMappingResponse(response, scheduleId) && response.configuration.mappingStatus === 'LOCKED' &&
      response.configuration.version === snapshot.expectedVersion + 1);
  }

  // =====================================
  // 18. KNOCKOUT CONTRACT VALIDATION
  // =====================================
  private knockoutRequest<T>(scheduleId: string, operation: (url: string) => Observable<T>, validate: (response: T) => boolean): Observable<T> {
    if (!this.nonBlank(scheduleId)) return throwError(() => new Error('Schedule ID is required.'));
    return defer(() => operation(`${this.apiUrl}/${encodeURIComponent(scheduleId)}/knockout`)).pipe(
      throwIfEmpty(() => new Error('Empty knockout response. Refresh configuration before retrying.')),
      map(response => {
        if (!validate(response)) throw new Error('Unexpected knockout response. Refresh configuration before retrying.');
        return response;
      })
    );
  }

  private nonBlank(value: unknown): value is string {
    return typeof value === 'string' && !!value.trim();
  }

  private supportedCount(value: number): boolean {
    return [2, 4, 8, 16, 32].includes(value);
  }

  private validMutationVersion(value: unknown): value is number {
    return SafeIntegerUtil.isValidVersion(value) && SafeIntegerUtil.isValidVersion(value + 1);
  }

  private validKnockoutConfiguration(c: MatchScheduleKnockoutConfigResponse): boolean {
    return !!c && this.nonBlank(c.id) && SafeIntegerUtil.isValidVersion(c.version) &&
      ['MANUAL', 'RANDOM'].includes(c.mappingMethod) && ['BEFORE_LEAGUE', 'AFTER_LEAGUE'].includes(c.mappingTiming) &&
      ['PENDING', 'DRAFT', 'LOCKED'].includes(c.mappingStatus) && typeof c.avoidSameGroupInFirstRound === 'boolean' &&
      (c.randomSeed === null || SafeIntegerUtil.isValidRandomSeed(c.randomSeed)) &&
      (c.mappingMethod !== 'MANUAL' || c.randomSeed === null) &&
      (c.mappingStatus === 'LOCKED' ? this.nonBlank(c.confirmedBy) && this.nonBlank(c.confirmedAt) && Number.isFinite(Date.parse(c.confirmedAt)) :
        c.confirmedBy === null && c.confirmedAt === null);
  }

  private validMappingResponse(r: KnockoutMappingResponse, scheduleId: string): boolean {
    if (!r || r.matchScheduleId !== scheduleId || !this.validKnockoutConfiguration(r.configuration) ||
        r.preview !== false || r.mappingMethod !== r.configuration.mappingMethod || r.randomSeed !== r.configuration.randomSeed ||
        !this.supportedCount(r.totalQualifiers) || !Array.isArray(r.mappings)) return false;
    if (r.configuration.mappingStatus === 'PENDING') return r.mappings.length === 0;
    if (r.mappings.some(slot => !slot || !slot.qualificationSlot || !this.nonBlank(slot.qualificationSlot.groupName))) return false;
    const slots = r.mappings.map(slot => ({ ...slot.qualificationSlot, bracketMatchNumber: slot.bracketMatchNumber, participantSide: slot.participantSide }));
    if (!this.validSlots(slots, r.totalQualifiers)) return false;
    if (r.configuration.avoidSameGroupInFirstRound) {
      const home = new Map(slots.filter(s => s.participantSide === 'HOME').map(s => [s.bracketMatchNumber, s.groupId]));
      if (slots.some(s => s.participantSide === 'AWAY' && home.get(s.bracketMatchNumber) === s.groupId)) return false;
    }
    return true;
  }

  private validSlots(slots: ReadonlyArray<{groupId: string; qualificationRank: number; bracketMatchNumber: number; participantSide: string}>, count: number): boolean {
    if (!this.supportedCount(count) || slots.length !== count) return false;
    const participants = new Set<string>();
    const positions = new Set<string>();
    for (const s of slots) {
      if (!s || !this.nonBlank(s.groupId) || !Number.isSafeInteger(s.qualificationRank) || s.qualificationRank < 1 || s.qualificationRank > 2147483647 ||
          !Number.isSafeInteger(s.bracketMatchNumber) || s.bracketMatchNumber < 1 || s.bracketMatchNumber > count / 2 ||
          !['HOME', 'AWAY'].includes(s.participantSide)) return false;
      participants.add(JSON.stringify([s.groupId, s.qualificationRank]));
      positions.add(JSON.stringify([s.bracketMatchNumber, s.participantSide]));
    }
    return participants.size === count && positions.size === count;
  }

  private slotSignature(slots: ReadonlyArray<{groupId: string; qualificationRank: number; bracketMatchNumber: number; participantSide: string}>): string {
    return JSON.stringify(slots.map(s => JSON.stringify([s.bracketMatchNumber, s.participantSide, s.groupId, s.qualificationRank])).sort());
  }
}
