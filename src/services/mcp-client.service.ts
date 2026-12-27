
import { randomUUID } from "crypto";

export type McpToolName =
    | "search_restaurants"
    | "get_menu"
    | "add_to_cart"
    | "remove_from_cart"
    | "clear_cart"
    | "view_cart"
    | "preview_order"
    | "place_order"
    | "track_order"
    | "cancel_order";

export async function callMcpTool(
    mcpUrl: string,
    accessToken: string,
    name: McpToolName,
    args: Record<string, unknown> = {}
) {
    const response = await fetch(mcpUrl, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: randomUUID(),
            method: "tools/call",
            params: {
                name,
                arguments: args,
            },
        }),
        cache: "no-store",
    });

    const responseText = await response.text();

    if (!response.ok) {
        throw new Error(
            `MCP request failed (${response.status}): ${responseText}`
        );
    }

    const dataLine = responseText
        .split(/\r?\n/)
        .find((line) => line.startsWith("data:"));

    const jsonPayload = dataLine ? dataLine.slice(5).trim() : responseText.trim();
    let envelope: {
        error?: { message?: string };
        result?: { content?: Array<{ type: string; text?: string }> };
    };

    try {
        envelope = JSON.parse(jsonPayload);
    } catch {
        throw new Error("Invalid MCP response: expected JSON or SSE data event.");
    }

    if (envelope.error) {
        throw new Error(
            envelope.error.message || "MCP tool execution failed."
        );
    }

    const toolText = envelope.result?.content?.find(
        (item: { type: string; text?: string }) =>
            item.type === "text"
    )?.text;

    if (!toolText) {
        throw new Error("MCP tool returned no text result.");
    }

    try {
        return JSON.parse(toolText);
    } catch {
        return {
            success: false,
            message: toolText,
        };
    }
}
