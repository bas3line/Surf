export interface APIResponse<T> {
  success: boolean
  data?: T
  error?: string
}

export interface WSMessage<T = unknown> {
  type: string
  payload: T
  timestamp: number
}

export function success<T>(data: T): APIResponse<T> {
  return { success: true, data }
}

export function error(message: string): APIResponse<never> {
  return { success: false, error: message }
}

export function jsonResponse<T>(data: APIResponse<T>, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

export function successResponse<T>(data: T, status = 200): Response {
  return jsonResponse(success(data), status)
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse(error(message), status)
}
