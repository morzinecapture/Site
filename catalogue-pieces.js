import { groupModels, modelId, modelKey } from './catalogue-modeles.js';

const groups = [
    ['screen', 'Écran', 'Screen', /(?:ecran|screen|display)/],
    ['battery', 'Batterie', 'Battery', /batterie|battery/],
    ['port', 'Connecteur de charge', 'Charging port', /connecteur|charging.port|charge.port/],
    ['camera', 'Caméra', 'Camera', /camera/],
    ['back', 'Vitre arrière', 'Back glass', /face.arriere|vitre.arriere|back.cover|back.glass/],
    ['speaker', 'Haut-parleur', 'Speaker', /haut.parleur|speaker/],
    ['case', 'Étui', 'Case', /\betui\b|\bcase\b/],
    ['cable', 'Câble', 'Cable', /\bcable\b/],
];
const key = (value) =>
    String(value || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
const unlisted = '__other__';

export function createPartFilters({ brand, brandName, catalogueBrand, t, onChange }) {
    const get = (id) => document.getElementById(id);
    const modelSearch = get('model-search'),
        model = get('part-model'),
        part = get('part-type');
    const custom = get('part-custom-brand'),
        customWrap = get('custom-brand-wrap');
    const option = get('part-variant'),
        optionWrap = get('part-variant-wrap');
    const note = get('part-source-note'),
        retry = get('part-source-retry');
    let models = [],
        stock = [],
        variants = [],
        active = false,
        directoryFailed = false;
    let modelGroups = new Map();
    let queryId = 0,
        variantState = 'idle',
        directoryTime = 0,
        loadingDirectory;
    const partLabel = (id) => {
        const row = groups.find(([value]) => value === id);
        return row ? t(row[1], row[2]) : id.replaceAll('_', ' ');
    };
    function partGroup(value) {
        const found = groups.find(([, , , pattern]) => pattern.test(key(value)));
        return found ? found[0] : key(value);
    }
    function stockModel(row) {
        if (
            row.model &&
            !/^(?:generic|universal|universel)$/i.test(row.model) &&
            key(row.model) !== key(row.name)
        )
            return row.model;
        const match = row.name?.match(
            /\b(?:iPhone\s+(?:\d+|SE|XR|XS)(?:\s+(?:Pro\s+Max|Pro|Plus|Mini|Max))?|Galaxy\s+[A-Z]\d+[A-Z]?(?:\s+[45]G)?|Pixel\s+\d+[a-z]?(?:\s+(?:Pro XL|Pro|XL|Fold))?)\b/i,
        );
        return match?.[0] || '';
    }
    function selectedBrand() {
        return brand.value === unlisted
            ? custom.value.trim()
            : brand.value
              ? brand.selectedOptions[0].text
              : '';
    }
    function selectedModel() {
        return model.value === unlisted ? modelSearch.value.trim() : model.value;
    }
    function device() {
        const b = selectedBrand(),
            m = selectedModel() || modelSearch.value.trim();
        return m && key(m).startsWith(key(b) + ' ') ? m : [b, m].filter(Boolean).join(' ');
    }
    function stockMatch(row) {
        const selected = selectedModel();
        const maker = catalogueBrand(row);
        const name = stockModel(row);
        const id = modelId(maker, name);
        const matchesModel = selected
            ? id === modelId(selectedBrand(), selected)
            : matchesSearch(modelGroups.get(id) || { label: name, aliases: [] });
        return (
            (!brand.value || key(catalogueBrand(row)) === key(selectedBrand())) &&
            matchesModel &&
            (!part.value || (part.value !== unlisted && partGroup(row.name) === part.value))
        );
    }
    function rebuildTypes() {
        const before = part.value;
        const ids = new Set(groups.slice(0, 6).map(([id]) => id));
        for (const item of variants) ids.add(partGroup(item.type));
        for (const row of stock)
            if (
                key(catalogueBrand(row)) === key(selectedBrand()) &&
                (!selectedModel() || modelId(selectedBrand(), stockModel(row)) === modelId(selectedBrand(), selectedModel()))
            )
                ids.add(partGroup(row.name));
        part.replaceChildren(
            new Option(
                selectedModel()
                    ? t('Toutes les pièces', 'All parts')
                    : t('Choisissez d’abord le modèle', 'Choose a model first'),
                '',
            ),
        );
        for (const id of [...ids].sort((a, b) => partLabel(a).localeCompare(partLabel(b))))
            part.add(new Option(partLabel(id), id));
        part.add(new Option(t('Autre pièce…', 'Other part…'), unlisted));
        if ([...part.options].some((opt) => opt.value === before)) part.value = before;
        part.disabled = !selectedModel();
    }
    function matchesSearch(group) {
        const query = modelKey(modelSearch.value);
        return !query || modelId(selectedBrand(), modelSearch.value) === modelId(selectedBrand(), group.label) ||
            [group.label, ...group.aliases].some(name => modelKey(selectedBrand() + ' ' + name).includes(query));
    }
    function rebuildModels() {
        const previous = model.value;
        const b = key(selectedBrand());
        const directoryNames = models.filter(row => key(brandName(row.brand)) === b).map(row => row.model);
        const stockNames = stock.filter(row => key(catalogueBrand(row)) === b).map(stockModel);
        modelGroups = groupModels(selectedBrand(), [...directoryNames, ...stockNames]);
        model.replaceChildren(
            new Option(
                b
                    ? t('Tous les modèles', 'All models')
                    : t('Choisissez d’abord la marque', 'Choose a brand first'),
                '',
            ),
        );
        const matches = [...modelGroups.values()].filter(matchesSearch).map(group => group.label);
        for (const name of matches.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })))
            model.add(new Option(name, name));
        if (b && modelSearch.value.trim() && !modelGroups.has(modelId(selectedBrand(), modelSearch.value)))
            model.add(
                new Option(t('Utiliser « ', 'Use “') + modelSearch.value.trim() + t(' »', '”'), unlisted),
            );
        if ([...model.options].some((opt) => opt.value === previous)) model.value = previous;
        modelSearch.disabled = !b;
        model.disabled = !b;
    }
    function rebuildBrands() {
        const previous = brand.value;
        const names = new Map();
        for (const label of [...models.map((row) => brandName(row.brand)), ...stock.map(catalogueBrand)])
            if (label) names.set(key(label), label);
        brand.length = 1;
        for (const [value, label] of [...names].sort((a, b) => a[1].localeCompare(b[1])))
            brand.add(new Option(label, value));
        brand.add(new Option(t('Autre marque…', 'Other brand…'), unlisted));
        if (previous === unlisted || names.has(previous)) brand.value = previous;
        customWrap.hidden = brand.value !== unlisted;
    }
    function showNote() {
        const failed = variantState === 'error';
        note.hidden = !active || (!directoryFailed && !failed && variantState !== 'loading');
        note.textContent = failed
            ? t(
                  'Les variantes sur commande n’ont pas pu être chargées.',
                  'Parts available to order could not be loaded.',
              )
            : directoryFailed
              ? t(
                    'Le répertoire complet des modèles est indisponible. Vous pouvez saisir votre modèle.',
                    'The full model directory is unavailable. You can enter your model.',
                )
              : t('Recherche des variantes…', 'Looking up part options…');
        retry.hidden = !active || (!failed && !directoryFailed);
    }
    async function refreshVariants() {
        const id = ++queryId;
        variants = [];
        variantState = 'idle';
        const b = selectedBrand(),
            m = selectedModel();
        if (active && b && m) {
            variantState = 'loading';
            showNote();
            rebuildTypes();
            onChange();
            const group = modelGroups.get(modelId(b, m));
            const names = group ? [...group.aliases] : [m];
            const responses = await Promise.allSettled(names.map(async raw => {
                const response = await fetch('/api/catalogue?' + new URLSearchParams({ type: 'variants', brand: b, model: raw }));
                if (!response.ok) throw Error();
                const data = await response.json();
                if (!Array.isArray(data.variants)) throw Error();
                return data.variants;
            }));
            if (id !== queryId) return;
            variants = responses.flatMap(result => result.status === 'fulfilled' ? result.value : []);
            variantState = responses.some(result => result.status === 'rejected') ? 'error' : 'ready';
        }
        showNote();
        rebuildTypes();
        onChange();
    }
    async function ensureDirectory() {
        if (Date.now() - directoryTime < 60 * 60 * 1000 || loadingDirectory) return;
        loadingDirectory = true;
        try {
            const response = await fetch('/api/catalogue?type=models');
            if (!response.ok) throw Error();
            const data = await response.json();
            if (!Array.isArray(data.models)) throw Error();
            models = data.models;
            directoryTime = Date.now();
            directoryFailed = false;
        } catch {
            directoryFailed = true;
        } finally {
            loadingDirectory = false;
        }
        if (active) {
            const selected = selectedModel();
            rebuildBrands();
            rebuildModels();
            if (selected) {
                const group = modelGroups.get(modelId(selectedBrand(), selected));
                if (group) model.value = group.label;
                refreshVariants();
            }
            showNote();
        }
    }
    function brandChanged() {
        customWrap.hidden = brand.value !== unlisted;
        if (customWrap.hidden) custom.value = '';
        modelSearch.value = '';
        model.value = '';
        part.value = '';
        rebuildModels();
        refreshVariants();
    }
    custom.addEventListener('input', brandChanged);
    modelSearch.addEventListener('input', () => {
        model.value = '';
        part.value = '';
        rebuildModels();
        refreshVariants();
    });
    modelSearch.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || !modelSearch.value.trim()) return;
        const exact = modelGroups.get(modelId(selectedBrand(), modelSearch.value));
        if (exact || [...model.options].some((opt) => opt.value === unlisted)) {
            event.preventDefault();
            model.value = exact?.label || unlisted;
            part.value = '';
            refreshVariants();
        }
    });
    model.addEventListener('change', () => {
        part.value = '';
        refreshVariants();
    });
    part.addEventListener('change', onChange);
    option.addEventListener('change', onChange);
    retry.addEventListener('click', () => {
        if (directoryFailed) ensureDirectory();
        if (variantState === 'error') refreshVariants();
    });
    return {
        activate(enabled) {
            active = enabled;
            queryId++;
            variants = [];
            variantState = 'idle';
            stock = [];
            modelSearch.value = '';
            model.value = '';
            part.value = '';
            custom.value = '';
            for (const label of document.querySelectorAll('[data-part-filter]')) label.hidden = !enabled;
            customWrap.hidden = true;
            showNote();
            optionWrap.hidden = true;
            option.value = '';
        },
        inventory(list) {
            stock = list;
            rebuildBrands();
            rebuildModels();
            rebuildTypes();
            ensureDirectory();
            if (selectedModel()) refreshVariants();
        },
        brandChanged,
        stockMatch,
        device,
        filterVariants(candidates) {
            if (!selectedModel() || !part.value || part.value === unlisted) {
                optionWrap.hidden = true;
                option.value = '';
                return candidates;
            }
            const variantName = (row) => [row.name, row.quality].filter(Boolean).join(' · ');
            const names = [...new Set(candidates.map(variantName))].sort((a, b) => a.localeCompare(b));
            const previous = option.value;
            option.replaceChildren(new Option(t('Toutes les références', 'All part options'), ''));
            for (const name of names) option.add(new Option(name, name));
            optionWrap.hidden = names.length < 2;
            if (names.includes(previous) && !optionWrap.hidden) option.value = previous;
            return option.value ? candidates.filter((row) => variantName(row) === option.value) : candidates;
        },
        partLabel: () => (part.value && part.value !== unlisted ? partLabel(part.value) : ''),
        supplierRows() {
            if (!selectedModel() || !part.value || part.value === unlisted) return [];
            const seen = new Set();
            return variants
                .filter((v) => partGroup(v.type) === part.value)
                .flatMap((v) => {
                    const label = [partLabel(part.value), v.label || v.quality].filter(Boolean).join(' · ');
                    const quality = v.label && key(v.quality) !== key(v.label) ? v.quality : null;
                    const id = key(label + ' ' + (quality || ''));
                    if (seen.has(id)) return [];
                    seen.add(id);
                    return [
                        {
                            brand: selectedBrand(),
                            model: selectedModel(),
                            name: label,
                            quality,
                            in_stock: false,
                        },
                    ];
                });
        },
    };
}
