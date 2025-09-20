import { Routes } from '@angular/router';
import { LandingPageComponent } from './components/landing-page/landing-page.component';
import { DemoPageComponent } from './components/demo-page/demo-page.component';

export const routes: Routes = [
    { path: '', component: LandingPageComponent },
    { path: 'demo', component: DemoPageComponent },
    { path: '**', redirectTo: '' }
];
