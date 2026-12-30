import { Component } from '@angular/core'
import { InlineCardComponent } from './inline-card.component'
// Plain Vite cannot load `templateUrl` (that needs Angular's own build), so import the file as text.
import template from './app.component.html?raw'

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [InlineCardComponent],
  template
})
export class AppComponent {
  count = 0

  increment(): void {
    this.count++
  }
}
