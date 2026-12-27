/**
 * Canonical allergen normalization so user/evaluator inputs like
 * "peanuts", "tree nuts", "eggs", "milk", "wheat", or "soya"
 * ALWAYS match database tokens ('peanut', 'tree_nut', 'egg', 'dairy', 'gluten', 'soy', 'shellfish').
 */
const ALIAS_TO_CANONICAL: Record<string, string> = {
    peanut: "peanut",
    peanuts: "peanut",
    groundnut: "peanut",
    groundnuts: "peanut",
    nut: "tree_nut",
    nuts: "tree_nut",
    tree_nut: "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "tree-nut": "tree_nut",
    "tree-nuts": "tree_nut",
    treenut: "tree_nut",
    treenuts: "tree_nut",
    almond: "tree_nut",
    cashew: "tree_nut",
    egg: "egg",
    eggs: "egg",
    dairy: "dairy",
    milk: "dairy",
    lactose: "dairy",
    cheese: "dairy",
    butter: "dairy",
    ghee: "dairy",
    gluten: "gluten",
    wheat: "gluten",
    soy: "soy",
    soya: "soy",
    soybean: "soy",
    soybeans: "soy",
    shellfish: "shellfish",
    prawn: "shellfish",
    prawns: "shellfish",
    shrimp: "shellfish",
    crab: "shellfish",
    seafood: "shellfish",
};

export function normalizeAllergen(raw: string): string {
    const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!cleaned) return "";
    if (ALIAS_TO_CANONICAL[cleaned]) return ALIAS_TO_CANONICAL[cleaned];
    // Singularize trailing 's' as a safe fallback
    const singular = cleaned.endsWith("s") && cleaned.length > 3 ? cleaned.slice(0, -1) : cleaned;
    return ALIAS_TO_CANONICAL[singular] || singular;
}

export function dishContainsExcludedAllergen(
    dishAllergens: string[] | null | undefined,
    userAllergens: string[] | null | undefined
): string | null {
    const excluded = new Set(
        (userAllergens ?? []).map(normalizeAllergen).filter(Boolean)
    );
    if (excluded.size === 0) return null;

    for (const raw of dishAllergens ?? []) {
        const canonical = normalizeAllergen(String(raw));
        if (canonical && excluded.has(canonical)) {
            return raw;
        }
    }
    return null;
}
