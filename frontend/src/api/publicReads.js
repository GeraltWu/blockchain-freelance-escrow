const pending = new Map()

// Share only in-flight public reads; never cache a completed or failed response.
export function sharePublicRead(key, load) {
  if (pending.has(key)) return pending.get(key)
  const request = Promise.resolve().then(load).finally(() => {
    if (pending.get(key) === request) pending.delete(key)
  })
  pending.set(key, request)
  return request
}
