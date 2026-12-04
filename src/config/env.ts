import type { DataMode } from '@/types'

export interface AppEnvironmentConfig {
  dataMode: DataMode
  apiBaseUrl: string
  supabaseUrl: string
  supabaseAnonKey: string
}

const metaEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}
const rawMode = (metaEnv.VITE_DATA_MODE || 'mock').toLowerCase()

export const appEnv: AppEnvironmentConfig = {
  dataMode: rawMode === 'api' ? 'api' : 'mock',
  apiBaseUrl: (metaEnv.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, ''),
  supabaseUrl: (metaEnv.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseAnonKey: metaEnv.VITE_SUPABASE_ANON_KEY || '',
}

export function isApiBackendConfigured(): boolean {
  return Boolean(appEnv.apiBaseUrl && appEnv.supabaseUrl && appEnv.supabaseAnonKey)
}
