import { Component, OnDestroy, OnInit } from '@angular/core';

import {
  Router,
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
  NavigationEnd
} from '@angular/router';

import { filter, Subscription } from 'rxjs';

import { AuthService } from '../../core/services/auth';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss'
})
export class MainLayoutComponent implements OnInit, OnDestroy {

  // =====================================
  // 1. Component State
  // =====================================

  pageTitle = 'Dashboard';

  isLoggingOut = false;

  isTestingTokenRefresh = false;

  tokenRefreshTestMessage = '';

  private routerSubscription?: Subscription;

  // =====================================
  // 2. Constructor
  // =====================================

  constructor(
    private router: Router,
    private authService: AuthService
  ) {}

  // =====================================
  // 3. Component Initialization
  // =====================================

  ngOnInit(): void {

    this.updatePageTitle(this.router.url);

    this.routerSubscription = this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd)
      )
      .subscribe((event: NavigationEnd) => {

        this.updatePageTitle(event.urlAfterRedirects);

      });

  }

  // =====================================
  // 4. Dynamic Page Title
  // =====================================

  private updatePageTitle(url: string): void {

    const route = url.split('?')[0].split('#')[0];

    const pageTitles: Record<string, string> = {
      '/dashboard': 'Dashboard',
      '/tournaments': 'Tournaments',
      '/cricket-groups': 'Cricket Groups',
      '/players': 'Players',
      '/teams': 'Teams',
      '/auctions': 'Auctions',
      '/tournament-groups': 'Tournament Groups',
      '/tournament-groups/create': 'Create Group Configuration',
      '/match-schedules': 'Match Schedules'
    };

    // Exact routes take priority over dynamic routes.
    if (pageTitles[route]) {
      this.pageTitle = pageTitles[route];
      return;
    }

    // Tournament Group Configuration Details
    if (/^\/tournament-groups\/[^/]+$/.test(route)) {
      this.pageTitle = 'Group Configuration Details';
      return;
    }

    this.pageTitle = 'Dashboard';

  }

  // =====================================
  // 5. Logout
  // =====================================

  logout(): void {

    if (this.isLoggingOut) {
      return;
    }

    this.isLoggingOut = true;

    this.authService.logout().subscribe({

      next: () => {
        this.isLoggingOut = false;
        this.router.navigate(['/login']);
      },

      error: () => {
        // Local tokens are cleared by AuthService even if
        // the backend logout request fails.
        this.isLoggingOut = false;
        this.router.navigate(['/login']);
      }

    });

  }

  // =====================================
  // 6. Component Cleanup
  // =====================================

  ngOnDestroy(): void {

    this.routerSubscription?.unsubscribe();

  }

}
