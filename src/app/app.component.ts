import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ProgressService } from './core/services/progress.service';
import { VocabDataService } from './core/services/vocab-data.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class App {
  // Eagerly initialize data and persisted theme/progress at app startup
  protected readonly vocabData = inject(VocabDataService);
  protected readonly progress = inject(ProgressService);
}
