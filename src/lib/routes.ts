export interface Route {
  path: string
  label: string
  index: string
}

export const ROUTES: Route[] = [
  { path: 'ecuries/', label: 'Écuries', index: '01' },
  { path: 'calendrier/', label: 'Calendrier', index: '02' },
  { path: 'histoire/', label: 'Histoire', index: '03' },
]

export const href = (path: string): string => `${import.meta.env.BASE_URL}${path}`

export function currentRoute(pathname: string = location.pathname): Route | null {
  return ROUTES.find((r) => pathname.endsWith(`/${r.path}`) || pathname.endsWith(`/${r.path}index.html`)) ?? null
}
