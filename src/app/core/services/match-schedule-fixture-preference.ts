
import { Injectable, inject } from '@angular/core';

import { HttpClient } from '@angular/common/http';

import {
  Observable,
  defer,
  map,
  throwError,
  throwIfEmpty
} from 'rxjs';

import { API_CONFIG } from '../config/api.config';

import {
  FixturePreferenceRequest,
  FixturePreferenceResponse
} from '../models/match-schedule/match-schedule-fixture-preference.model';


@Injectable({
  providedIn: 'root'
})
export class MatchScheduleFixturePreferenceService {

  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${API_CONFIG.BASE_URL}/match-schedules`;


  // ==========================================
  // 1. GET ALL FIXTURE PREFERENCES
  // ==========================================

  getPreferences(
    scheduleId: string
  ): Observable<FixturePreferenceResponse[]> {

    return this.preferenceRequest(
      scheduleId,

      url => this.http.get<FixturePreferenceResponse[]>(url),

      response => {

        if (!Array.isArray(response)) {
          return false;
        }

        const ids = new Set<string>();
        const pairs = new Set<string>();

        for (const preference of response) {

          if (!this.validResponse(preference, scheduleId)) {
            return false;
          }

          const pair = this.pairKey(
            preference.team1Id,
            preference.team2Id
          );

          if (ids.has(preference.id) || pairs.has(pair)) {
            return false;
          }

          ids.add(preference.id);
          pairs.add(pair);
        }

        return true;
      }
    );
  }


  // ==========================================
  // 2. GET FIXTURE PREFERENCE BY ID
  // ==========================================

  getPreference(
    scheduleId: string,
    preferenceId: string
  ): Observable<FixturePreferenceResponse> {

    if (!this.nonBlank(preferenceId)) {
      return throwError(
        () => new Error('Preference ID is required.')
      );
    }

    return this.preferenceRequest(
      scheduleId,

      url => this.http.get<FixturePreferenceResponse>(
        `${url}/${encodeURIComponent(preferenceId)}`
      ),

      response =>
        this.validResponse(response, scheduleId) &&
        response.id === preferenceId
    );
  }


  // ==========================================
  // 3. CREATE FIXTURE PREFERENCE
  // ==========================================

  createPreference(
    scheduleId: string,
    request: FixturePreferenceRequest
  ): Observable<FixturePreferenceResponse> {

    const error = this.validateRequest(request);

    if (error) {
      return throwError(() => new Error(error));
    }

    const snapshot = this.createSnapshot(request);

    return this.preferenceRequest(
      scheduleId,

      url => this.http.post<FixturePreferenceResponse>(
        url,
        snapshot
      ),

      response =>
        this.validResponse(response, scheduleId) &&
        this.matchesRequest(response, snapshot)
    );
  }


  // ==========================================
  // 4. UPDATE FIXTURE PREFERENCE
  // ==========================================

  updatePreference(
    scheduleId: string,
    preferenceId: string,
    request: FixturePreferenceRequest
  ): Observable<FixturePreferenceResponse> {

    if (!this.nonBlank(preferenceId)) {
      return throwError(
        () => new Error('Preference ID is required.')
      );
    }

    const error = this.validateRequest(request);

    if (error) {
      return throwError(() => new Error(error));
    }

    const snapshot = this.createSnapshot(request);

    return this.preferenceRequest(
      scheduleId,

      url => this.http.put<FixturePreferenceResponse>(
        `${url}/${encodeURIComponent(preferenceId)}`,
        snapshot
      ),

      response =>
        this.validResponse(response, scheduleId) &&
        response.id === preferenceId &&
        this.matchesRequest(response, snapshot)
    );
  }


  // ==========================================
  // 5. DELETE FIXTURE PREFERENCE
  // ==========================================

  deletePreference(
    scheduleId: string,
    preferenceId: string
  ): Observable<void> {

    if (!this.nonBlank(scheduleId)) {
      return throwError(
        () => new Error('Schedule ID is required.')
      );
    }

    if (!this.nonBlank(preferenceId)) {
      return throwError(
        () => new Error('Preference ID is required.')
      );
    }

    return this.http.delete<void>(
      `${this.preferenceUrl(scheduleId)}/${encodeURIComponent(preferenceId)}`
    );
  }


  // ==========================================
  // 6. FIXTURE PREFERENCE API URL
  // ==========================================

  private preferenceUrl(
    scheduleId: string
  ): string {

    return `${this.apiUrl}/${encodeURIComponent(scheduleId)}/fixture-preferences`;
  }


  // ==========================================
  // 7. COMMON API REQUEST HANDLER
  // ==========================================

  private preferenceRequest<T>(
    scheduleId: string,
    operation: (url: string) => Observable<T>,
    validate: (response: T) => boolean
  ): Observable<T> {

    if (!this.nonBlank(scheduleId)) {
      return throwError(
        () => new Error('Schedule ID is required.')
      );
    }

    return defer(
      () => operation(this.preferenceUrl(scheduleId))
    ).pipe(

      throwIfEmpty(
        () => new Error(
          'Empty fixture preference response. Refresh preferences before retrying.'
        )
      ),

      map(response => {

        if (!validate(response)) {

          throw new Error(
            'Unexpected fixture preference response. Refresh preferences before retrying.'
          );
        }

        return response;
      })
    );
  }


  // ==========================================
  // 8. REQUEST VALIDATION
  // ==========================================

  private validateRequest(
    request: FixturePreferenceRequest
  ): string | null {

    if (!request || typeof request !== 'object') {
      return 'Fixture preference request is required.';
    }

    if (!this.nonBlank(request.team1Id) ||
        !this.nonBlank(request.team2Id)) {

      return 'Both tournament teams are required.';
    }

    if (request.team1Id === request.team2Id) {
      return 'Please select two different teams.';
    }

    if (
      request.preferenceType !== 'EXACT_MATCH_POSITION' &&
      request.preferenceType !== 'MATCH_POSITION_RANGE'
    ) {
      return 'Invalid fixture preference type.';
    }

    if (!this.validPosition(request.minimumPosition)) {
      return 'Minimum match position must be a positive integer.';
    }

    if (typeof request.mandatory !== 'boolean') {
      return 'Preference priority is required.';
    }

    if (request.preferenceType === 'EXACT_MATCH_POSITION') {

      if (
        request.maximumPosition != null &&
        request.maximumPosition !== request.minimumPosition
      ) {
        return 'Exact match preference must have identical minimum and maximum positions.';
      }

      return null;
    }

    const maximumPosition = request.maximumPosition;

    if (!this.validPosition(maximumPosition)) {
      return 'Maximum match position must be a positive integer.';
    }

    if (maximumPosition < request.minimumPosition) {
      return 'Maximum match position cannot be less than minimum match position.';
    }

    return null;
  }


  // ==========================================
  // 9. CREATE DETACHED REQUEST SNAPSHOT
  // ==========================================

  private createSnapshot(
    request: FixturePreferenceRequest
  ): FixturePreferenceRequest {

    return {

      team1Id: request.team1Id,

      team2Id: request.team2Id,

      preferenceType: request.preferenceType,

      minimumPosition: request.minimumPosition,

      maximumPosition:
        request.preferenceType === 'EXACT_MATCH_POSITION'
          ? request.minimumPosition
          : request.maximumPosition,

      mandatory: request.mandatory

    };
  }


  // ==========================================
  // 10. RESPONSE VALIDATION
  // ==========================================

  private validResponse(
    response: FixturePreferenceResponse,
    scheduleId: string
  ): boolean {

    if (!response || typeof response !== 'object') {
      return false;
    }

    if (
      !this.nonBlank(response.id) ||
      response.matchScheduleId !== scheduleId ||
      !this.nonBlank(response.groupId) ||
      !this.nonBlank(response.groupName) ||
      !this.nonBlank(response.team1Name) ||
      !this.nonBlank(response.team2Name)
    ) {
      return false;
    }

    if (
      !this.validPosition(response.maximumPosition) ||
      !this.nonBlank(response.createdAt) ||
      !this.nonBlank(response.updatedAt)
    ) {
      return false;
    }

    return this.validateRequest(response) === null;
  }


  // ==========================================
  // 11. VERIFY MUTATION RESPONSE
  // ==========================================

  private matchesRequest(
    response: FixturePreferenceResponse,
    request: FixturePreferenceRequest
  ): boolean {

    return (

      this.pairKey(
        response.team1Id,
        response.team2Id
      ) === this.pairKey(
        request.team1Id,
        request.team2Id
      ) &&

      response.preferenceType === request.preferenceType &&

      response.minimumPosition === request.minimumPosition &&

      response.maximumPosition === request.maximumPosition &&

      response.mandatory === request.mandatory

    );
  }


  // ==========================================
  // 12. UNORDERED TEAM PAIR KEY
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
  // 13. MATCH POSITION VALIDATION
  // ==========================================

  private validPosition(
    value: unknown
  ): value is number {

    return (

      typeof value === 'number' &&

      Number.isSafeInteger(value) &&

      value >= 1 &&

      value <= 2147483647

    );
  }


  // ==========================================
  // 14. STRING VALIDATION
  // ==========================================

  private nonBlank(
    value: unknown
  ): value is string {

    return typeof value === 'string' &&
      value.trim().length > 0;
  }

}
