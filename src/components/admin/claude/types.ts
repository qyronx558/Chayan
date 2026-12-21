export interface ClaudeConnection {
  id: string
  clientName: string
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string
}

export interface ClaudeAccess {
  address: string
  enabled: boolean
  hasTwoFactor: boolean
  connections: ClaudeConnection[]
}
