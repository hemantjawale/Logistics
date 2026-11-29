import axios from 'axios'
export interface ApiError { message: string; status?: number; code?: string }
export function handleApiError(error: unknown): ApiError {
  if (axios.isAxiosError<{ error?: string | { message?: string; code?: string }; message?: string }>(error)) {
    const data = error.response?.data
    return { message: (typeof data?.error === 'string' ? data.error : data?.error?.message) || data?.message || error.message, status: error.response?.status, code: typeof data?.error === 'object' ? data.error.code : error.code }
  }
  return { message: error instanceof Error ? error.message : 'An unexpected error occurred' }
}
export const getErrorMessage = (error: unknown) => handleApiError(error).message
export function isErrorLike(error: unknown): error is Error { return error instanceof Error }
export function isApiError(error: unknown): error is ApiError { return typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string' }
