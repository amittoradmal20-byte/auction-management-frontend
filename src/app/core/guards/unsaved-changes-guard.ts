import { CanDeactivateFn } from '@angular/router';

// =====================================
// 1. UNSAVED CHANGES CONTRACT
// =====================================
export interface UnsavedChangesAware {
  canDeactivate(): boolean;
}

// =====================================
// 2. REUSABLE NAVIGATION GUARD
// =====================================
export const unsavedChangesGuard: CanDeactivateFn<UnsavedChangesAware> =
  component => component.canDeactivate();
