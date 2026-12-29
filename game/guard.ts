import type { IncomingHttpHeaders } from 'node:http'

const OWN = new Set(['same-origin', 'none'])

export function sameSite({ host, origin }: IncomingHttpHeaders) {
  return Boolean(host && origin && URL.canParse(origin) && new URL(origin).host === host)
}

export function welcome(headers: IncomingHttpHeaders, port: number) {
  const { host, origin, 'sec-fetch-site': from } = headers
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false
  if (origin !== undefined && origin !== `http://${host}`) return false
  return from === undefined || OWN.has(String(from))
}
