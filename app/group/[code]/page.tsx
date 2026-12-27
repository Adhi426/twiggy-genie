import { Suspense } from "react";
import GroupOrderClient from "./GroupOrderClient";

async function GroupOrderLoader({
    params,
}: {
    params: Promise<{ code: string }>;
}) {
    const { code } = await params;
    return <GroupOrderClient code={code} />;
}

export default function GroupOrderPage({
    params,
}: {
    params: Promise<{ code: string }>;
}) {
    return (
        <Suspense
            fallback={
                <main className="group-page-shell">
                    <div className="restaurant-state">
                        <div className="restaurant-loader" />
                        <p>Loading shared group order…</p>
                    </div>
                </main>
            }
        >
            <GroupOrderLoader params={params} />
        </Suspense>
    );
}
