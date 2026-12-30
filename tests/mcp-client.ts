import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { POST } from '@/app/mcp/route';

type Block = { type: string; text?: string; mimeType?: string };

/** Claude, підключений до нашого сервера MCP. */
export async function connect(): Promise<Client> {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:3100/mcp'), {
      fetch: (url, init) => POST(new Request(url, init)),
    }),
  );
  return client;
}

export async function callTool(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as Block[];
  return {
    failed: result.isError === true,
    content,
    text: content.map((block) => block.text ?? '').join('\n'),
  };
}
