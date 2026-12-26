// Real-time Server-Sent Events (SSE) Hub
// Broadcasts live mutations to public visitors and authenticated admin clients
// so changes appear instantaneously without refreshing any page.

const publicClients = new Set();
const adminClients = new Set();

export function addPublicClient(res) {
  publicClients.add(res);
  res.on('close', () => publicClients.delete(res));
}

export function addAdminClient(res) {
  adminClients.add(res);
  res.on('close', () => adminClients.delete(res));
}

function sendEvent(clients, event, payload) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

export function broadcastPublic(event, payload = {}) {
  sendEvent(publicClients, event, { ...payload, ts: Date.now() });
  sendEvent(adminClients, event, { ...payload, ts: Date.now() });
}

export function broadcastAdmin(event, payload = {}) {
  sendEvent(adminClients, event, { ...payload, ts: Date.now() });
}
