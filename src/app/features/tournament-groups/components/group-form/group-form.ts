import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TournamentGroupResponse } from '../../../../core/models/tournament-group.model';

export interface GroupFormValue {
  name: string;
  description: string | null;
  displayOrder: number;
}

@Component({
  selector: 'app-group-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './group-form.html',
  styleUrl: './group-form.scss'
})
export class GroupForm implements OnChanges {

  // =====================================
  // 1. INPUTS AND OUTPUTS
  // =====================================
  @Input() groups: readonly TournamentGroupResponse[] = [];
  @Input() editingGroup: TournamentGroupResponse | null = null;
  @Input() isSubmitting = false;
  @Input() submissionBlocked = false;
  @Input() errorMessage = '';
  @Output() saveGroup = new EventEmitter<GroupFormValue>();
  @Output() cancelForm = new EventEmitter<void>();

  // =====================================
  // 2. REACTIVE FORM
  // =====================================
  private readonly fb = inject(FormBuilder);
  readonly groupForm = this.fb.group({
    name: this.fb.nonNullable.control('', [
      Validators.required, Validators.maxLength(100),
      control => this.validateName(control)
    ]),
    description: this.fb.nonNullable.control('', [Validators.maxLength(500)]),
    displayOrder: this.fb.control<number | null>(1, [
      Validators.required, Validators.min(1), Validators.max(2147483647),
      control => this.validateDisplayOrder(control)
    ])
  });

  // =====================================
  // 3. INPUT CHANGE HANDLING
  // =====================================
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['editingGroup'] || (changes['groups'] && !this.groupForm.dirty)) {
      this.initializeForm();
    }
    if (changes['isSubmitting']) {
      if (this.isSubmitting) this.groupForm.disable({ emitEvent: false });
      else this.groupForm.enable({ emitEvent: false });
    }
    if (changes['groups'] || changes['editingGroup']) {
      this.groupForm.controls.name.updateValueAndValidity({ emitEvent: false });
      this.groupForm.controls.displayOrder.updateValueAndValidity({ emitEvent: false });
    }
  }

  private initializeForm(): void {
    const group = this.editingGroup;
    this.groupForm.reset({
      name: group?.name ?? this.suggestGroupName(),
      description: group?.description ?? '',
      displayOrder: group?.displayOrder ?? this.suggestDisplayOrder()
    }, { emitEvent: false });
  }

  // =====================================
  // 4. DEFAULT GROUP SUGGESTIONS
  // =====================================
  private suggestGroupName(): string {
    const used = new Set(this.groups.map(group => group.name.trim().toLowerCase()));
    for (let index = 1; ; index++) {
      let value = index;
      let suffix = '';
      while (value > 0) {
        value--;
        suffix = String.fromCharCode(65 + value % 26) + suffix;
        value = Math.floor(value / 26);
      }
      const name = `Group ${suffix}`;
      if (!used.has(name.toLowerCase())) return name;
    }
  }

  private suggestDisplayOrder(): number {
    const used = new Set(this.groups.map(group => group.displayOrder));
    const highest = this.groups.reduce((max, group) => Math.max(max, group.displayOrder), 0);
    if (highest < 2147483647) return highest + 1;
    let order = 1;
    while (used.has(order)) order++;
    return order;
  }

  // =====================================
  // 5. CUSTOM VALIDATION
  // =====================================
  private validateName(control: AbstractControl): ValidationErrors | null {
    const name = String(control.value ?? '').trim().toLowerCase();
    if (!name) return { blankName: true };
    return this.groups.some(group => group.id !== this.editingGroup?.id &&
      group.name.trim().toLowerCase() === name) ? { duplicateName: true } : null;
  }

  private validateDisplayOrder(control: AbstractControl): ValidationErrors | null {
    const order = control.value;
    if (order === null || order === undefined) return null;
    if (!Number.isInteger(order)) return { integer: true };
    return this.groups.some(group => group.id !== this.editingGroup?.id &&
      group.displayOrder === order) ? { duplicateOrder: true } : null;
  }

  // =====================================
  // 6. TEMPLATE GETTERS
  // =====================================
  get isEditMode(): boolean { return this.editingGroup !== null; }
  get nameLength(): number { return this.groupForm.controls.name.value.length; }
  get descriptionLength(): number { return this.groupForm.controls.description.value.length; }
  get canSubmit(): boolean { return !this.isSubmitting && !this.submissionBlocked && this.groupForm.valid; }

  // =====================================
  // 7. SUBMIT AND CANCEL
  // =====================================
  submitForm(): void {
    if (this.isSubmitting) return;
    this.groupForm.markAllAsTouched();
    if (!this.canSubmit) return;
    const value = this.groupForm.getRawValue();
    if (value.displayOrder === null) return;
    this.saveGroup.emit({
      name: value.name.trim(),
      description: value.description.trim() || null,
      displayOrder: value.displayOrder
    });
  }

  cancel(): void {
    if (this.isSubmitting) return;
    if (this.groupForm.dirty && !window.confirm('Discard unsaved group changes?')) return;
    this.cancelForm.emit();
  }
}
