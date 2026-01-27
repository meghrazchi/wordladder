declare module 'virtual:pwa-register' {
  export interface RegisterSWOptions {
    immediate?: boolean
    onRegistered?: (registration?: ServiceWorkerRegistration) => void
  }

  export function registerSW(options?: RegisterSWOptions): void
}
