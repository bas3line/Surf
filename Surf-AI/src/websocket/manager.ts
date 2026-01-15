import type { ServerWebSocket } from "bun"
import type { WSMessage } from "../types"

interface ClientData {
  id: string
  userId?: string
  teamId?: string
  meetingId?: string
}

type WSClient = ServerWebSocket<ClientData>

class ConnectionManager {
  private clients = new Map<string, WSClient>()

  addClient(ws: WSClient, id: string, metadata?: Partial<ClientData>): void {
    ws.data = { id, ...metadata }
    this.clients.set(id, ws)
  }

  removeClient(id: string): void {
    this.clients.delete(id)
  }

  getClient(id: string): WSClient | undefined {
    return this.clients.get(id)
  }

  broadcast<T>(message: WSMessage<T>): void {
    const data = JSON.stringify(message)
    for (const client of this.clients.values()) {
      client.send(data)
    }
  }

  broadcastToTeam<T>(teamId: string, message: WSMessage<T>): void {
    const data = JSON.stringify(message)
    for (const client of this.clients.values()) {
      if (client.data.teamId === teamId) {
        client.send(data)
      }
    }
  }

  broadcastToMeeting<T>(meetingId: string, message: WSMessage<T>): void {
    const data = JSON.stringify(message)
    for (const client of this.clients.values()) {
      if (client.data.meetingId === meetingId) {
        client.send(data)
      }
    }
  }

  sendToClient<T>(clientId: string, message: WSMessage<T>): boolean {
    const client = this.clients.get(clientId)
    if (client) {
      client.send(JSON.stringify(message))
      return true
    }
    return false
  }

  getClientCount(): number {
    return this.clients.size
  }

  getTeamClients(teamId: string): WSClient[] {
    return Array.from(this.clients.values()).filter((c) => c.data.teamId === teamId)
  }

  getMeetingClients(meetingId: string): WSClient[] {
    return Array.from(this.clients.values()).filter((c) => c.data.meetingId === meetingId)
  }
}

export const connectionManager = new ConnectionManager()
export type { ClientData, WSClient }
