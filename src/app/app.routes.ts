import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'play/match',
    loadComponent: () =>
      import('./features/games/multiple-choice/multiple-choice.component').then(
        (m) => m.MultipleChoiceComponent
      ),
  },
  {
    path: 'play/sentences',
    loadComponent: () =>
      import('./features/games/sentence-builder/sentence-builder.component').then(
        (m) => m.SentenceBuilderComponent
      ),
  },
  {
    path: 'play/conjugation',
    loadComponent: () =>
      import('./features/games/conjugation-forge/conjugation-forge.component').then(
        (m) => m.ConjugationForgeComponent
      ),
  },
  {
    path: 'play/numbers',
    loadComponent: () =>
      import('./features/games/numbers-counters/numbers-counters.component').then(
        (m) => m.NumbersCountersComponent
      ),
  },
  {
    path: 'play/flashcards',
    loadComponent: () =>
      import('./features/games/flashcards/flashcards.component').then((m) => m.FlashcardsComponent),
  },
  {
    path: 'play/positions',
    loadComponent: () =>
      import('./features/games/positions-lab/positions-lab.component').then(
        (m) => m.PositionsLabComponent
      ),
  },
  {
    path: 'play/calendar',
    loadComponent: () =>
      import('./features/games/calendar-lab/calendar-lab.component').then(
        (m) => m.CalendarLabComponent
      ),
  },
  {
    path: 'grammar',
    loadComponent: () =>
      import('./features/grammar/grammar-guide.component').then((m) => m.GrammarGuideComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
