import 'zone.js'
import '@angular/compiler' // compiles the templates in the browser
import { bootstrapApplication } from '@angular/platform-browser'
import { AppComponent } from './app/app.component'

bootstrapApplication(AppComponent).catch((err: unknown) => console.error(err))
