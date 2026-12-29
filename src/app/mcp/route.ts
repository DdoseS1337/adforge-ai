import { createMcpHandler } from '@modelcontextprotocol/server';
import { createMcpServer } from '@/server/mcp';

// Host та Origin перевіряє src/proxy.ts, він стоїть перед усіма маршрутами.
const handler = createMcpHandler(createMcpServer);

const serve = (request: Request) => handler.fetch(request);

export { serve as DELETE, serve as GET, serve as POST };
