
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

export interface EvalTokenPayload extends jwt.JwtPayload {
    sub: string;
    token_type: "eval";
    profile: {
        diet: "veg" | "jain" | "eggetarian" | "nonveg";
        allergens: string[];
        city: string;
        budget: number;
    };
}

export function verifyAccessToken(
    request: NextRequest
): EvalTokenPayload | null {
    try {
        const secret = process.env.JWT_SECRET;

        if (!secret) {
            return null;
        }

        const authorization = request.headers.get("authorization");

        if (!authorization?.startsWith("Bearer ")) {
            return null;
        }

        const token = authorization.slice(7).trim();

        if (!token) {
            return null;
        }

        const decoded = jwt.verify(token, secret, {
            issuer: "twiggy-genie",
            audience: "twiggy-genie",
        });

        if (typeof decoded === "string") {
            return null;
        }

        if (
            decoded.token_type !== "eval" ||
            typeof decoded.sub !== "string" ||
            !decoded.profile
        ) {
            return null;
        }

        return decoded as EvalTokenPayload;
    } catch {
        // Invalid, expired or incorrectly signed token.
        return null;
    }
}
