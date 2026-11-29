import axios from 'axios'
export const internationalApi = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001/api', timeout: 15000 })
internationalApi.interceptors.request.use(config => {
  const token = localStorage.getItem('international_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})
