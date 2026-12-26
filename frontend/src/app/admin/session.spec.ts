import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { open } from '../testing';
import { Login } from './login';
import { Session, askForLogin } from './session';

const url = '/api/admin/workshops/1';
const refused = { status: 401, statusText: 'Unauthorized' };

function start() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(withInterceptors([askForLogin])), provideHttpClientTesting()],
  });
  return {
    http: TestBed.inject(HttpClient),
    api: TestBed.inject(HttpTestingController),
    session: TestBed.inject(Session),
  };
}

describe('Session', () => {
  it('when the login ends, it waits for a new one and sends the same request again', () => {
    const { http, api, session } = start();
    const answers: unknown[] = [];
    http.put(url, { title: 'What I typed' }).subscribe((answer) => answers.push(answer));
    api.expectOne(url).flush(null, refused);
    expect(session.state()).toBe('out');
    api.expectNone(url);

    session.start();
    expect(session.state()).toBe('in');
    const again = api.expectOne(url);
    expect(again.request.body).toEqual({ title: 'What I typed' });
    again.flush('saved');
    expect(answers).toEqual(['saved']);
  });

  it('a new login in another tab works here too, and a login can end again', () => {
    const { http, api, session } = start();
    const answers: unknown[] = [];
    http.put(url, {}).subscribe((answer) => answers.push(answer));
    api.expectOne(url).flush(null, refused);
    http.get('/api/admin/settings').subscribe(); // the admin came back to this tab
    api.expectOne('/api/admin/settings').flush({});
    expect(session.state()).toBe('in');
    api.expectOne(url).flush(null, refused);
    expect(session.state()).toBe('out');
    session.start();
    api.expectOne(url).flush('saved');
    expect(answers).toEqual(['saved']);
  });

  it('without internet, the login form stays', () => {
    const { http, api, session } = start();
    http.get(url).subscribe();
    api.expectOne(url).flush(null, refused);
    http.get('/api/admin/settings').subscribe({ error: () => {} });
    api.expectOne('/api/admin/settings').error(new ProgressEvent('offline'));
    expect(session.state()).toBe('out');
  });

  it('an answer without 401 means: logged in', () => {
    const { http, api, session } = start();
    const errors: number[] = [];
    http.get(url).subscribe({ error: (e) => errors.push(e.status) });
    expect(session.state()).toBe('unknown');
    api.expectOne(url).flush(null, { status: 404, statusText: 'Not Found' });
    expect(session.state()).toBe('in');
    expect(errors).toEqual([404]); // the page still gets the error
  });
});

describe('Login', () => {
  const answers = { email: 'admin@example.com', password: 'a long password' };

  it('asks for both answers', async () => {
    const { api, press, texts } = await open(Login);
    await press('Log in');
    api.expectNone('/api/admin/login');
    expect(texts('.error')).toEqual(['Enter your email.', 'Enter your password.']);
  });

  it('shows the error of the API and keeps what was typed', async () => {
    const { answer, field, fill, press, texts } = await open(Login);
    await fill(answers);
    await press('Log in');
    const body = await answer('/api/admin/login', { detail: 'Wrong email or password.' }, 401);
    expect(body).toEqual(answers);
    expect(texts('[role=alert]')).toEqual(['Wrong email or password.']);
    expect(field('#email').value).toBe(answers.email);
    expect(TestBed.inject(Session).state()).toBe('unknown');
  });

  it('starts only when the browser kept the cookie', async () => {
    const { answer, fill, press, texts } = await open(Login);
    await fill(answers);
    await press('Log in');
    await answer('/api/admin/login', {});
    await answer('/api/admin/me', {}, 401);
    expect(texts('[role=alert]')[0]).toContain('did not keep the login');
    await press('Log in');
    await answer('/api/admin/login', {});
    await answer('/api/admin/me', {});
    expect(TestBed.inject(Session).state()).toBe('in');
  });

  it('can show the password', async () => {
    const { field, tap } = await open(Login);
    expect(field('#password').type).toBe('password');
    await tap('[type=checkbox]');
    expect(field('#password').type).toBe('text');
  });
});
