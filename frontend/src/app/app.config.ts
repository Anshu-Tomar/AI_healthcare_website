import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withRouterConfig,
} from '@angular/router';
import { SiteStore } from './api/load';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
      // Keeps utm_source and the other ad values in the address when people open another page.
      withRouterConfig({ defaultQueryParamsHandling: 'preserve' }),
    ),
    // The API says "no-store", so Angular would load the same public data again on the phone.
    provideClientHydration(withHttpTransferCacheOptions({ includeNonCacheableRequests: true })),
    // Not waiting here: it loads at the same time as the page. The server still sends both.
    provideAppInitializer(() => void inject(SiteStore).load().subscribe()),
  ],
};
