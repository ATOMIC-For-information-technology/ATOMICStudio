# Hello Angular — ATOMIC Studio Example

A minimal Angular project demonstrating ATOMIC Studio's **click-to-edit** support for Angular components.

## Features Demonstrated

1. **External HTML Templates (`.component.html`)**:
   - `src/app/app.component.html` contains the heading, the orbits and the button.
   - Clicking `<h1 ...>`, `<p ...>`, or `<button (click)="addLap()">` in the live preview resolves to the exact line in `src/app/app.component.html`.

2. **Inline Component Templates (`.component.ts`)**:
   - `src/app/inline-card.component.ts` defines an inline template via the `@Component({ template: \`...\` })` decorator.
   - Clicking its text maps to the exact source line inside `src/app/inline-card.component.ts`.

3. **Event Bindings & Nested Components**:
   - Demonstrates event binding `(click)="addLap()"`.
   - Demonstrates nested component `<app-inline-card>` rendered within the parent template.

## How it is set up

This example uses plain Vite and compiles its templates in the browser (`@angular/compiler`), to stay small.
Plain Vite cannot load `templateUrl`, so `app.component.ts` imports its HTML file with `?raw` instead.
Projects made with the Angular CLI use their own build. There, a click opens the component's file when
Angular provides that information, not the exact template line.

## Running in ATOMIC Studio

Run `npm install` once in the repository root, then:

1. Open ATOMIC Studio.
2. Open the `examples/hello-angular` directory.
3. Click **Run** in the toolbar to start the development preview server.
4. Toggle **Select element** (cursor icon) in the preview toolbar.
5. Click on:
   - The **"Welcome to ATOMIC Studio"** heading to jump to `src/app/app.component.html` line 2.
   - The **"Set it in motion"** button to jump to `src/app/app.component.html` line 10.
   - The line of text below the button to jump to `src/app/inline-card.component.ts` line 7.
