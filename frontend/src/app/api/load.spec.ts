import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID, RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, convertToParamMap } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { Loaded, SiteStore, loadPayment, loadWorkshop } from './load';
import { Workshop } from './models';

describe('load', () => {
  const response: ResponseInit = {};

  beforeEach(() => {
    delete response.status;
    TestBed.configureTestingModule({
      providers: [provideHttpClientTesting(), { provide: RESPONSE_INIT, useValue: response }],
    });
  });
  const api = () => TestBed.inject(HttpTestingController);

  function open(slug: string) {
    const route = { paramMap: convertToParamMap({ slug }) } as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      loadWorkshop(route, {} as RouterStateSnapshot),
    ) as Observable<Loaded<Workshop>>;
    return firstValueFrom(result);
  }

  it('returns the workshop', async () => {
    const result = open('demo');
    api().expectOne('/api/workshops/demo').flush({ title: 'Demo' });
    expect(await result).toEqual({ data: { title: 'Demo' }, problem: null });
    expect(response.status).toBeUndefined();
  });

  it('answers 404 for an unknown workshop', async () => {
    const result = open('a/../b');
    api()
      .expectOne('/api/workshops/a%2F..%2Fb')
      .flush(null, { status: 404, statusText: 'Not found' });
    expect(await result).toEqual({ data: null, problem: 'missing' });
    expect(response.status).toBe(404);
  });

  it('answers 503 when the API is down', async () => {
    const result = open('demo');
    api().expectOne('/api/workshops/demo').error(new ProgressEvent('error'));
    expect(await result).toEqual({ data: null, problem: 'offline' });
    expect(response.status).toBe(503);
  });

  it('does not load a payment on our server', () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    const route = { paramMap: convertToParamMap({ token: 'abc' }) } as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      loadPayment(route, {} as RouterStateSnapshot),
    );
    expect(result).toEqual({ data: null, problem: null });
  });

  it('still opens the page when the site settings do not load', async () => {
    const store = TestBed.inject(SiteStore);
    const done = firstValueFrom(store.load());
    api().expectOne('/api/site').flush(null, { status: 500, statusText: 'Error' });
    await done;
    expect(store.site()).toEqual({ contactEmail: '', refundPolicy: '' });
  });
});
