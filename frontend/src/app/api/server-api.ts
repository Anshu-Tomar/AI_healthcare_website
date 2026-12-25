import { FetchBackend, HttpEvent, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

/** Address of the Python API, seen from this Node server. Only server code may import this file. */
export const apiUrl = (process.env['API_URL'] || 'http://localhost:8000').replace(/\/+$/, '');

/** While rendering on the server, "/api/..." goes straight to the Python API. */
@Injectable()
export class ServerApiBackend extends FetchBackend {
  override handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const { pathname, search } = new URL(request.url, 'http://localhost');
    const isApi = pathname.startsWith('/api/');
    return super.handle(isApi ? request.clone({ url: apiUrl + pathname + search }) : request);
  }
}
