import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpParams,
  HttpResponse
} from '@angular/common/http';

import { Observable, throwError } from 'rxjs';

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

    const versionError = this.validateGroupConfigurationVersion(request);
    if (versionError) {
      return throwError(() => new Error(versionError));
    }

    return this.http.post<MatchScheduleResponse>(
      this.apiUrl,
      request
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

    const versionError = this.validateGroupConfigurationVersion(request);
    if (versionError) {
      return throwError(() => new Error(versionError));
    }

    return this.http.post<MatchSchedulePreviewResponse>(
      `${this.apiUrl}/preview`,
      request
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
    request: MatchScheduleCreateRequest
  ): string | null {

    if (request.competitionFormat !== 'GROUP_BASED_LEAGUE') {
      return null;
    }

    const version = request.groupConfigurationVersion;

    if (version == null || !Number.isSafeInteger(version) || version < 0) {
      return 'Group configuration version must be a non-negative safe integer.';
    }

    return null;
  }
}
