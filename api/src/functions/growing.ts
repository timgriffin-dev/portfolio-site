// Registers /api/growing with Azure Functions (programming model v4). Nothing else lives here:
// the logic is ../growing.ts, a plain GET() that takes no input, so nothing a visitor sends
// (query, path, body, headers, sign-in) can reach it. This handler passes it nothing.
import { app } from "@azure/functions";
import { GET } from "../growing.ts";

app.http("growing", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "growing",
  handler: async () => {
    const reply = await GET();
    return { status: reply.status, headers: Object.fromEntries(reply.headers), body: await reply.text() };
  },
});
