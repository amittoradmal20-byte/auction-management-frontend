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
}
