import { Component } from '@angular/core'

@Component({
  selector: 'app-inline-card',
  standalone: true,
  template: `
    <p>This line lives in its own file. Click it to go there.</p>
  `
})
export class InlineCardComponent {}
