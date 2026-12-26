import { FetchBackend, HttpEvent, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl } from '../../server/settings';

/** While rendering on the server, "/api/..." goes straight to the Python API. */
@Injectable()
export class ServerApiBackend extends FetchBackend {
  override handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const { pathname, search } = new URL(request.url, 'http://localhost');
    const isApi = pathname.startsWith('/api/');
    return super.handle(isApi ? request.clone({ url: apiUrl + pathname + search }) : request);
  }
}
