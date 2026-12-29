/*
 * Local stand-in for @appdeploy/client, used only by `npm run dev:local`.
 * It sends API calls to the live EdeafyX backend and treats the visitor as signed out.
 */
const BASE = 'https://api-v2.appdeploy.ai/app/edeafyx-05h21i';

async function request(method: string, url: string, data?: unknown) {
  const res = await fetch(BASE + url, {
    method,
    headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw { response: { status: res.status, data: body }, message: 'status code ' + res.status };
  return { data: body };
}

export const api = {
  get: (url: string) => request('GET', url),
  post: (url: string, data?: unknown) => request('POST', url, data ?? {}),
  put: (url: string, data?: unknown) => request('PUT', url, data ?? {}),
  delete: (url: string) => request('DELETE', url)
};

export const auth = {
  isSignedIn: () => false,
  signIn: async () => {
    throw new Error('Sign in works on the deployed site only.');
  },
  signOut: async () => undefined
};

export const ws = { connect: () => ({ on: () => undefined, close: () => undefined, subscribe: () => () => undefined }) };
