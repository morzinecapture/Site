// Keep the supplier's exact spellings for its exact-match parts lookup.
export const modelKey = value => String(value || '').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');

const appleAliases = new Map();
for (const [label, ...aliases] of [
    ['iPhone SE (2016)', 'iPhone SE (1st Gen)', 'iPhone SE 2016 (SE)', 'SE1'],
    ['iPhone SE (2020)', 'iPhone SE 2020 (SE2)', 'SE 2', 'SE 2020'],
    ['iPhone SE (2022)', 'iPhone SE (2022 5G)', 'iPhone SE 2022 (SE3)', 'SE3'],
    // Hardware identifiers from Apple's "Identify your iPad model" directory.
    ['iPad (1st)', 'iPad 1th gen a1337 (2 pièces)'],
    ['iPad (4th)', 'A1458'],
    ['iPad (5th)', 'A1822'],
    ['iPad (6th)', 'IPAD 6 "2018" A1893', 'A1893'],
    ['iPad (A16)', 'iPad 11eme gen'],
    ['iPad Air (1st)', 'A1474'],
    ['iPad Air 2', 'AIR 2'],
    ['iPad Air (M1)', 'iPad Air (5th)', 'IPAD AIR 5'],
    ['iPad mini (A17 Pro)', 'A2993'],
    ['iPad Pro 11 (2nd)', 'A2230 (iPad Pro 11" 2020)', 'A2230'],
    ['iPad Pro 11 (M1)', 'a2377'],
    ['iPad Pro 12.9 (M1)', '12.9 5em', '12.9 5eme gen'],
]) {
    for (const name of [label, ...aliases]) appleAliases.set(modelKey(name), label);
}

function appleLabel(name) {
    const key = modelKey(name.replace(/^Apple\s+/i, ''));
    const known = appleAliases.get(key) || appleAliases.get(key.replace(/^iphone(se.*)$/, '$1'));
    if (known) return known;
    const phone = key.match(/^(?:iphone)?(\d{1,2}(?:gs|g|s|c|e)?|xs|xr|x)(promax|pro|plus|mini|max)?$/);
    if (!phone) return name;
    const number = phone[1].replace(/^x.*|g(s)?$/g, s => s.toUpperCase());
    const suffix = { promax: 'Pro Max', pro: 'Pro', plus: 'Plus', mini: 'mini', max: 'Max' }[phone[2]];
    return ['iPhone', number, suffix].filter(Boolean).join(' ');
}

function withoutBrand(brand, name) {
    const prefix = brand.trim().toLowerCase() + ' ';
    return name.toLowerCase().startsWith(prefix) ? name.slice(prefix.length).trim() : name;
}

export function modelId(brand, name) {
    let label = withoutBrand(brand, String(name || '').trim());
    if (brand.toLowerCase() === 'apple') label = appleLabel(label);
    if (brand.toLowerCase() === 'samsung') {
        label = label.replace(/^Galaxy\s+/i, '').replace(/^(?:z\s*)?(flip|fold)\s*(\d)/i, 'Z $1 $2');
    }
    return modelKey(label);
}

export function groupModels(brand, names) {
    const groups = new Map();
    for (const raw of names) {
        const id = modelId(brand, raw);
        if (!id) continue;
        const label = brand.toLowerCase() === 'apple' ? appleLabel(raw) : raw;
        // Prefer a complete model name from the directory over a shorthand from a repair.
        const qualified = label.toLowerCase().startsWith(brand.toLowerCase() + ' ') || /^Galaxy\s/i.test(label);
        const group = groups.get(id) || { label, qualified, aliases: new Set() };
        group.aliases.add(raw);
        if (!group.qualified && qualified) Object.assign(group, { label, qualified });
        groups.set(id, group);
    }
    return groups;
}
