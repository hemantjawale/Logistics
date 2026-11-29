import axios, { AxiosError } from 'axios'
import { handleApiError } from '../utils/errorHandler'

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api'

export const api = axios.create({
  baseURL: API_URL,
  timeout: 60000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  const activeOrgId = localStorage.getItem('activeOrganizationId')
  config.headers = config.headers ?? {}
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (activeOrgId) {
    config.headers['x-organization-id'] = activeOrgId
  }
  return config
})

// Add response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    console.error('API Error:', error);
    error.message = handleApiError(error).message;
    return Promise.reject(error);
  }
)
