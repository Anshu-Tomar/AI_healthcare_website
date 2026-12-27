import { HttpBackend } from '@angular/common/http';
import { ApplicationConfig, REQUEST, inject, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { siteOrigin } from '../server/settings';
import { ServerApiBackend } from './api/server-api';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { SITE_ORIGIN } from './layout/page-head';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    { provide: HttpBackend, useClass: ServerApiBackend },
    {
      provide: SITE_ORIGIN,
      useFactory: () => siteOrigin(new URL(inject(REQUEST)?.url ?? 'http://localhost').host),
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
