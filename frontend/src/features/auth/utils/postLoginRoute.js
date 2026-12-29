// Only known, protected internal routes are eligible for a return after login.
export const DEFAULT_AUTHENTICATED_ROUTE = '/workspace'
const allowedPath = /^(?:\/(?:workspace|board|settings)|\/(?:applications|interviews|follow-ups)(?:\/[A-Za-z0-9_-]+)?)\/?$/
const hasControlCharacters = value => Array.from(value).some(character => {
  const code = character.charCodeAt(0)
  return code < 32 || code === 127
})

export function getPostLoginRoute(returnTo) {
  const { pathname, search = '', hash = '' } = returnTo ?? {}
  if (typeof pathname !== 'string' || !allowedPath.test(pathname)
    || typeof search !== 'string' || (search && !search.startsWith('?'))
    || typeof hash !== 'string' || (hash && !hash.startsWith('#'))
    || hasControlCharacters(pathname + search + hash)) {
    return DEFAULT_AUTHENTICATED_ROUTE
  }
  return { pathname, search, hash }
}
