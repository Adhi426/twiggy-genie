
import { NextRequest, NextResponse } from "next/server";

import { verifyAccessToken } from "../../../src/lib/auth";
import { runGenieAgent } from "../../../src/services/gemini.service";

export async function POST(request: NextRequest) {
    try {
        // Verify the user's access token.
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Unauthorized. Please provide a valid access token.",
                },
                { status: 401 }
            );
        }

        // Read the conversation messages.
        const body = await request.json();
        const messages = body.messages;

        if (
            !Array.isArray(messages) ||
            messages.length === 0 ||
            messages.length > 20
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Please provide between 1 and 20 messages.",
                },
                { status: 400 }
            );
        }

        // Validate each message.
        for (const message of messages) {
            if (
                !message ||
                !["user", "assistant"].includes(message.role) ||
                typeof message.content !== "string" ||
                message.content.trim().length === 0 ||
                message.content.length > 4000
            ) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "Invalid conversation message.",
                    },
                    { status: 400 }
                );
            }
        }

        // The latest message must come from the user.
        if (messages[messages.length - 1].role !== "user") {
            return NextResponse.json(
                {
                    success: false,
                    message: "The latest message must be from the user.",
                },
                { status: 400 }
            );
        }

        // Forward the token to the authenticated MCP server.
        const authorization = request.headers.get("authorization");
        const accessToken = authorization!.slice(7).trim();

        const mcpUrl =
            process.env.MCP_SERVER_URL ||
            new URL("/api/mcp", request.url).toString();

        // Run the Gemini agent.
        const reply = await runGenieAgent(
            messages,
            mcpUrl,
            accessToken
        );

        return NextResponse.json({
            success: true,
            reply,
            ui_cards:
                reply &&
                typeof reply === "object" &&
                "ui_cards" in reply &&
                Array.isArray(reply.ui_cards)
                    ? reply.ui_cards
                    : [],
            tool_trace:
                reply &&
                typeof reply === "object" &&
                "tool_trace" in reply &&
                Array.isArray(reply.tool_trace)
                    ? reply.tool_trace
                    : [],
        });
    } catch (error) {
        console.error("Chat API error:", error);

        const raw =
            error instanceof Error ? error.message : "Unable to process your message.";
        const isTransientBusy =
            /\b(503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded)\b/i.test(
                raw
            );

        return NextResponse.json(
            {
                success: false,
                code: isTransientBusy ? "AI_TEMPORARILY_BUSY" : "CHAT_ERROR",
                message: isTransientBusy
                    ? "Twiggy Genie is temporarily busy due to high AI demand. Please send your message again in a few seconds!"
                    : raw,
            },
            { status: isTransientBusy ? 503 : 500 }
        );
    }
}
