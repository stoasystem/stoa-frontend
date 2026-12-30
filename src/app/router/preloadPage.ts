import { pageRoutes } from '@/app/router/routeManifest'

/** Starts loading the code of the page at a route's own path (`/chapter/:unitId`), for a page the reader is likely to go to next. */
export function preloadPage(path: string) {
  pageRoutes.find((route) => route.path === path)?.page.preload()
}
