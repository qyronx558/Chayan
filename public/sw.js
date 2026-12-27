/* Shows alerts for followed jobs and exams. It never stores pages, so it can't show an old one. */
const ICON = "/icons/icon-192.png"
const BADGE = "/icons/badge-96.png"

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("push", (event) => {
  if (!event.data) return
  const { title, body, path, tag } = event.data.json()
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: ICON, badge: BADGE, data: { path } }))
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(openPage(event.notification.data?.path))
})

async function openPage(path) {
  const target = new URL(path || "/following", self.location.origin)
  const url = target.origin === self.location.origin ? target.href : self.location.origin
  const windows = await self.clients.matchAll({ type: "window" })
  const open = windows.find((client) => client.url === url)
  return open ? open.focus() : self.clients.openWindow(url)
}
