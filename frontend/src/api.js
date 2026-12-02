// Every call goes to the API Gateway (via the /api proxy) with the JWT as a Bearer token.
const BASE = '/api'

export function getSession() {
  try {
    return JSON.parse(localStorage.getItem('ss_session'))
  } catch {
    return null
  }
}

export function saveSession(session) {
  if (session) localStorage.setItem('ss_session', JSON.stringify(session))
  else localStorage.removeItem('ss_session')
}

export async function api(path, { method = 'GET', body } = {}) {
  const session = getSession()
  const headers = { 'Content-Type': 'application/json' }
  if (session?.token) headers.Authorization = `Bearer ${session.token}`

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })

  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }

  if (!res.ok) {
    // Validation errors come back as { field: message }
    const fieldErrors =
      data && typeof data === 'object' && !data.message && !data.error
        ? Object.values(data).join(', ')
        : null
    const message =
      (data && (data.message || data.error)) || fieldErrors || `Request failed (${res.status})`
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return data
}
