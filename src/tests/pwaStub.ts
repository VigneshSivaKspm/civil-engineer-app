/** Stand-in for the service worker registration module, which only exists inside a Vite app build. */
export const useRegisterSW = () => ({
  needRefresh: [false, () => {}] as const,
  offlineReady: [false, () => {}] as const,
  updateServiceWorker: async () => {},
})
