import { Location } from '@angular/common';
import {
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { merge } from 'rxjs';
import { Workshop } from '../api/models';
import { formatAmount, formatCount } from '../shared/format';
import { FormSender } from '../shared/form-sender';
import { WorkshopDetails } from '../workshop/workshop-details';
import { AdminField } from './admin-field';
import { AdminWorkshop } from './models';
import { Part } from './part';
import { Rows } from './rows';
import { SaveBar } from './save-bar';
import { when } from './text';
import { Unsaved } from './unsaved';
import {
  WorkshopFormGroup,
  agendaRow,
  faqRow,
  feeRow,
  suggestSlug,
  textRow,
  workshopBody,
  workshopForm,
} from './workshop-values';

const STATUSES = [
  { value: 'draft', name: 'Draft', text: 'Only you can see it.' },
  { value: 'upcoming', name: 'Open', text: 'People can register and pay.' },
  { value: 'full', name: 'Full', text: 'People can only join the waiting list.' },
  { value: 'completed', name: 'Completed', text: 'It is under "Past workshops".' },
];

/** Add or edit one workshop. After the first save, a new workshop is a normal one. */
@Component({
  selector: 'app-workshop-form',
  imports: [AdminField, Part, ReactiveFormsModule, RouterLink, Rows, SaveBar, WorkshopDetails],
  templateUrl: './workshop-form.html',
  styleUrl: './workshop-form.css',
})
export class WorkshopForm implements OnInit {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly location = inject(Location);
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly unsaved = inject(Unsaved);

  /** null = a new workshop */
  readonly workshop = input.required<AdminWorkshop | null>();
  protected readonly current = linkedSignal(() => this.workshop());
  protected readonly isNew = computed(() => !this.workshop());
  /** Made with "Duplicate", and still without its own date and web address */
  protected readonly isCopy = computed(() => {
    const w = this.workshop();
    return w?.status === 'draft' && /-copy(-\d+)?$/.test(w.slug);
  });

  protected form!: WorkshopFormGroup;
  protected sender!: FormSender;
  /** The answers now. It changes with every letter, so the page always shows the newest. */
  protected readonly values = signal<WorkshopFormGroup['value']>({});
  protected readonly withTimes = signal(false);
  protected readonly preview = signal<Workshop | null>(null);
  private scrollPosition = 0;
  private readonly wasSaved = signal(false);

  protected readonly statuses = STATUSES;
  protected readonly textRow = textRow;
  protected readonly feeRow = feeRow;
  protected readonly agendaRow = agendaRow;
  protected readonly faqRow = faqRow;

  ngOnInit(): void {
    const w = this.workshop();
    this.form = workshopForm(w);
    this.sender = runInInjectionContext(this.injector, () => new FormSender(this.form));
    this.withTimes.set(!!w?.agenda.some((item) => item.time));
    this.values.set(this.form.value);
    this.unsaved.watch(this.form);

    const { title, date, slug, fees } = this.form.controls;
    fees.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      // The name of a fee depends on the other fees, so check all of them again.
      for (const fee of fees.controls) {
        fee.controls.label.updateValueAndValidity({ emitEvent: false });
      }
      this.sender.refresh();
    });
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((values) => this.values.set(values));

    // New workshops and copies get their web address from the name and the date, until the admin
    // writes another one, or until the workshop is public: then its link can already be in an ad.
    if (!this.isNew() && !this.isCopy()) return;
    let suggested = slug.value;
    merge(title.valueChanges, date.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const saved = this.current();
        if (slug.value !== suggested || (saved && saved.status !== 'draft')) return;
        suggested = suggestSlug(title.value, date.value);
        slug.setValue(suggested);
      });
  }

  // ---------- What a closed part shows ----------

  protected isWrong(...fields: string[]): boolean {
    this.values(); // look again after every change
    return this.sender.hasError(...fields);
  }

  protected readonly status = computed(
    () => STATUSES.find((s) => s.value === this.values().status) ?? STATUSES[0],
  );

  protected readonly date = computed(() => {
    const { date, startTime = '', durationMinutes, timezone = '' } = this.values();
    if (!date) return 'No date yet';
    return when({ date, startTime, durationMinutes: Number(durationMinutes), timezone });
  });

  protected readonly feesAndSeats = computed(() => {
    const { fees = [], seatsTotal } = this.values();
    const parts = fees
      .filter((fee) => Number(fee.amount) > 0)
      .map((fee) => `${fee.label ?? ''} ${formatAmount(Number(fee.amount))}`.trim());
    if (Number(seatsTotal) > 0) parts.push(formatCount(Number(seatsTotal), 'seat'));
    return parts.join(', ') || 'No fee yet';
  });

  protected count(list: unknown[] | undefined, word: string): string {
    return list?.length ? formatCount(list.length, word) : 'Empty: the website does not show it.';
  }

  /** People often forget the new date after "Duplicate". */
  protected readonly isPast = computed(() => {
    const today = new Date().toLocaleDateString('sv'); // like 2027-01-09
    return !!this.values().date && this.values().date! < today;
  });

  // ---------- Save and preview ----------

  protected save(): void {
    const id = this.current()?.id;
    this.sender.send<AdminWorkshop>(
      id ? `/api/admin/workshops/${id}` : '/api/admin/workshops',
      () => workshopBody(this.form),
      (saved) => {
        this.form.markAsPristine();
        this.current.set(saved);
        this.wasSaved.set(true);
        this.sender.sending.set(false);
        // A new workshop stays on this page. The next save changes it.
        this.location.replaceState(`/admin/workshops/${saved.id}`);
      },
      undefined,
      id ? 'PUT' : 'POST',
    );
  }

  protected readonly saved = computed(() => {
    const w = this.current();
    if (!w || !this.wasSaved()) return '';
    if (w.isHidden) return 'Saved. The workshop is hidden.';
    return w.status === 'draft'
      ? 'Saved. Only you can see this draft.'
      : 'Saved. The website shows it now.';
  });

  protected readonly publicLink = computed(() => {
    const w = this.current();
    return w && w.publicState !== 'not public' ? `/workshops/${w.slug}` : '';
  });

  protected openPreview(): void {
    if (!this.sender.check()) return;
    const body = workshopBody(this.form);
    this.scrollPosition = this.window.scrollY;
    this.preview.set({
      ...body,
      status: body.status === 'draft' ? 'upcoming' : body.status,
      seatsLeft: null,
      linkPicture: '',
    });
    this.goTo('.preview button', 0);
  }

  protected closePreview(): void {
    this.preview.set(null);
    this.goTo('.show-preview', this.scrollPosition);
  }

  private goTo(button: string, top: number): void {
    const move = () => {
      this.host.querySelector<HTMLElement>(button)?.focus({ preventScroll: true });
      this.window.scrollTo({ top, behavior: 'instant' });
    };
    afterNextRender(move, { injector: this.injector });
  }
}
