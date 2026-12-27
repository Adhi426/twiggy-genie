
import { NextRequest, NextResponse } from "next/server";

import { verifyAccessToken } from "../../../src/lib/auth";
import { createMcpServer } from "../../../src/mcp/server";

import { WebStandardStreamableHTTPServerTransport } from
    "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

export async function POST(request: NextRequest) {
    try {
        // Verify the bearer token.
        const user = verifyAccessToken(request);

        if (!user) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Unauthorized.",
                },
                { status: 401 }
            );
        }

        // Create the MCP server for this authenticated user.
        const server = createMcpServer(user);

        // Use Web Standard transport for Next.js App Router.
        const transport =
            new WebStandardStreamableHTTPServerTransport({
                sessionIdGenerator: undefined,
            });

        await server.connect(transport);

        // Handle the incoming MCP request.
        return await transport.handleRequest(request);

    } catch (error) {
        console.error("MCP server error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "MCP request failed.",
            },
            { status: 500 }
        );
    }
}

export async function GET(request: NextRequest) {
    const user = verifyAccessToken(request);

    if (!user) {
        return NextResponse.json(
            {
                success: false,
                message: "Unauthorized.",
            },
            { status: 401 }
        );
    }

    return NextResponse.json({
        success: true,
        message: "Twiggy Genie MCP server is running.",
        transport: "Streamable HTTP",
        tools: 10,
    });
}

export async function DELETE(request: NextRequest) {
    const user = verifyAccessToken(request);

    if (!user) {
        return NextResponse.json(
            { success: false, message: "Unauthorized." },
            { status: 401 }
        );
    }

    return NextResponse.json({
        success: true,
        message: "Stateless MCP transport does not maintain sessions.",
    });
}
