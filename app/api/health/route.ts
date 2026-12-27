
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../src/lib/supabase/server";
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();

    // Test database access using the public restaurants table.
    const { error } = await supabase
      .from("restaurants")
      .select("id")
      .limit(1);

    if (error) {
      return NextResponse.json(
        {
          success: false,
          message: "Supabase database connection failed",
          error: error.message,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      application: "Twiggy Genie",
      database: "Connected",
      message: "Health check successful",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: "Health check failed",
        error:
          error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
