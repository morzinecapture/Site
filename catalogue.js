import { photos } from './catalogue-photos.js';
import { createPartFilters } from './catalogue-pieces.js';
import { mountSearch } from './catalogue-recherche.js';

const english = document.documentElement.lang === 'en';
const t = (fr, en) => english ? en : fr;
const searchContainer = document.querySelector('[data-catalogue-search]');
const repairHome = searchContainer.dataset.catalogueSearch === 'repair';
mountSearch(searchContainer, t);
const usualPartDelay = t('Pièce normalement disponible sous 24 h', 'Usually available within 24 hours');
const home = english ? 'index_en.html' : 'index.html';
const imagesOrigin = 'https://king-of-gsm-b2c.vercel.app';
const money = new Intl.NumberFormat(english ? 'en-IE' : 'fr-FR', { style: 'currency', currency: 'EUR' });
const byId = id => document.getElementById(id);
const search = byId('catalogue-search');
const brand = byId('catalogue-brand');
const results = byId('catalogue-results');
const status = byId('catalogue-status');
const missingPanel = byId('catalogue-missing');
const more = byId('catalogue-more');
const retry = byId('catalogue-retry');
const store = new Map();
const maxAge = 60_000;
const pageSize = 12;
let category;
let rows;
let limit;
let requestSequence = 0;
const partFilters = createPartFilters({brand, brandName, catalogueBrand, t, onChange() {
    limit = pageSize;
    render();
}});

function fold(value) {
    return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function brandName(raw) {
    const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (/^(?:generic|generique|universal|universel)(?:\s*\/\s*(?:generic|generique|universal|universel))?$/i.test(fold(name))) return t('Universel', 'Universal');
    const known = { apple: 'Apple', iphone: 'Apple', samsung: 'Samsung', nokia: 'Nokia', alcatel: 'Alcatel', motorola: 'Motorola', huawei: 'Huawei', oppo: 'OPPO', redmi: 'Redmi', xiaomi: 'Xiaomi', bundy: 'Bundy', google: 'Google', sony: 'Sony', honor: 'Honor' };
    const key = fold(name).split(/[\s/]+/)[0];
    return known[key] || name;
}

function catalogueBrand(row) {
    const maker = brandName(row.brand);
    if (maker !== t('Universel', 'Universal') || !row.name) return maker;
    // Some workshop records use Generic/Universal even though the supplier title names a specific device.
    const label = [row.model, row.name].join(' ');
    const named = [];
    if (/\b(?:iphone|ipad)\s*\d|\bapple\b/i.test(label)) named.push('Apple');
    if (/\bgalaxy\s+[aszmfj]\s*\d|\bsamsung\b/i.test(label)) named.push('Samsung');
    if (/\bpixel\s*\d|\bgoogle\b/i.test(label)) named.push('Google');
    if (named.length > 1) return t('Multimarque', 'Multiple brands');
    if (named.length === 1) return named[0];
    return /\b(cable|adaptateur|chargeur)\b.*\busb/i.test(fold(label)) ? maker : t('Autres', 'Other');
}

function node(tag, text, className) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (className) item.className = className;
    return item;
}

function contact(label, message) {
    const link = node('a', label, 'collection-link');
    link.href = home + '#contact';
    link.addEventListener('click', () => {
        const body = typeof message === 'function' ? message() : message;
        try { sessionStorage.setItem('morzine-catalogue-intent', body); } catch { /* The contact form also accepts a manually entered message. */ }
    });
    return link;
}

function compact(value) {
    return fold(value).replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');
}

function modelPhoto(row) {
    const maker = compact(brandName(row.brand));
    let model = compact(row.model);
    if (maker && model.startsWith(maker)) model = model.slice(maker.length);
    if (maker === 'apple' && /^(?:[0-9]|xr$|xs|se)/.test(model)) model = 'iphone' + model;
    return photos[maker + '/' + model];
}

function publicProductPhoto(photo) {
    if (!photo) return null;
    try {
        const url = new URL(photo);
        return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash &&
            url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/') ? url : null;
    } catch { return null; }
}

function picture(row) {
    const figure = node('figure', '', 'collection-picture');
    const candidates = [];
    const unit = publicProductPhoto(row.photo);
    const sharedImage = unit?.pathname.split('/').includes('phone-models');
    if (unit && !sharedImage) candidates.push({ url: unit.href, label: t('Photo de l’appareil', 'Device photo'), layout: 'unit' });
    const reference = modelPhoto(row);
    if (reference) {
        const { slug, kind, layout } = reference;
        const label = kind === 'photo' ? t('Photo du modèle', 'Model photo')
            : kind === 'range' ? t('Illustration de la gamme', 'Range illustration') : t('Illustration du modèle', 'Model illustration');
        candidates.push({ url: imagesOrigin + '/assets/model-studio/' + slug + '.webp', label, layout,
            credit: imagesOrigin + '/credits-visuels.html#' + slug });
    }
    if (sharedImage) candidates.push({ url: unit.href, label: t('Visuel du modèle', 'Model image'), layout: 'photograph' });
    if (compact(brandName(row.brand)) === 'samsung' && compact(row.model) === 'galaxya164g') {
        candidates.push({ url: 'catalogue-galaxy-a16.jpg', layout: 'photograph', label: t('Photo de la gamme Galaxy A16', 'Galaxy A16 range photo'),
            credit: 'https://commons.wikimedia.org/wiki/File:Galaxy_A16_front.jpg', author: 'Maksdroider', license: 'https://creativecommons.org/licenses/by-sa/4.0/' });
    }
    function next() {
        figure.replaceChildren();
        const image = candidates.shift();
        if (!image) {
            figure.className = 'collection-picture collection-no-photo';
            figure.textContent = t('Photo sur demande', 'Photo on request');
            return;
        }
        const img = node('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.alt = image.label + ' · ' + row.model;
        img.className = image.layout;
        img.addEventListener('error', next, { once: true });
        img.src = image.url;
        figure.append(img);
        if (image.credit) {
            const caption = node('figcaption');
            const link = node('a', image.author ? image.label + ' · ' + image.author : image.label);
            link.href = image.credit;
            link.setAttribute('aria-label', image.label + ' · ' + row.model + ' · ' + t('Crédits', 'Credits'));
            caption.append(link);
            if (image.license) {
                const license = node('a', 'CC BY-SA 4.0');
                license.href = image.license;
                license.rel = 'license';
                caption.append(' · ', license);
            }
            figure.append(caption);
        }
    }
    next();
    return figure;
}

function phoneCard(row) {
    const card = node('article', '', 'collection-card');
    const body = node('div', '', 'collection-card-body');
    body.append(node('small', brandName(row.brand), 'collection-brand'), node('h2', row.model));
    const details = [row.storage, row.color, row.grade ? 'Grade ' + row.grade : ''].filter(Boolean).join(' · ');
    if (details) body.append(node('p', details, 'collection-details'));
    body.append(node('p', row.partner ? t('Dispo sous 24 h', 'Available within 24 hours') : t('En boutique à Morzine', 'In store in Morzine'), 'collection-stock'));
    const price = row.price_eur;
    body.append(node('strong', Number.isFinite(price) ? money.format(price) : t('Prix sur demande', 'Price on request'), 'collection-price'));
    const description = [brandName(row.brand), row.model, details].filter(Boolean).join(' · ');
    body.append(contact(t('Me renseigner', 'Enquire'), t('Je souhaite me renseigner sur ', 'I would like to enquire about ') + description + '.'));
    card.append(picture(row), body);
    return card;
}

const partNames = new Map([
    ['ecran', ['Écran', 'Screen']], ['screen', ['Écran', 'Screen']], ['batterie', ['Batterie', 'Battery']], ['battery', ['Batterie', 'Battery']],
    ['connecteur_charge', ['Connecteur de charge', 'Charging port']], ['charging_port', ['Connecteur de charge', 'Charging port']],
    ['face_arriere', ['Vitre arrière', 'Back glass']], ['back_cover', ['Vitre arrière', 'Back glass']], ['camera', ['Caméra', 'Camera']],
    ['speaker', ['Haut-parleur', 'Speaker']],
]);
function partName(row) {
    const raw = String(row.name || '');
    const pair = partNames.get(fold(raw));
    if (pair) return t(...pair);
    const text = raw.replaceAll('_', ' ');
    if (!english) return text;
    return text.replace(/(?:é|e)cran complet/gi, 'Display assembly')
        .replace(/\bbatterie\b/gi, 'Battery').replace(/(?:é|e)tui wallet/gi, 'Wallet case')
        .replace(/câble/gi, 'Cable').replace(/\bvers\b/gi, 'to').replace(/\bnoir\b/gi, 'Black');
}

function partActions(device, part) {
    const actions = node('div', '', 'collection-actions');
    for (const [action, label] of [['part_order', t('Commander', 'Order')], ['appointment_request', t('Prendre rendez-vous', 'Book a repair')]]) {
        const link = node('a', label, 'collection-link');
        const context = new URLSearchParams({ action });
        if (device) context.set('device', device);
        if (part) context.set('part', part);
        link.href = (english ? 'demande_en.html#' : 'demande.html#') + context.toString();
        actions.append(link);
    }
    return actions;
}

function partContext(row) {
    const maker = catalogueBrand(row);
    const genericModel = !row.model || fold(row.model) === fold(row.name) || /^(universal|universel|generic)$/i.test(row.model.trim());
    const device = [maker, genericModel ? '' : row.model].filter(Boolean).join(' ');
    // Workshop records sometimes identify the model only in the original part name.
    const namedModel = row.name?.match(/\b(?:iPhone\s+(?:\d+|SE|XR|XS)(?:\s+(?:Pro\s+Max|Pro|Plus|Mini|Max))?|Galaxy\s+[A-Z]\d+[A-Z]?(?:\s+[45]G)?|(?:Google\s+)?Pixel\s+\d+[a-z]?)(?=\b)/i);
    const requestDevice = genericModel && maker !== t('Universel', 'Universal') ? (namedModel?.[0] || '') : device;
    return { device, requestDevice, part: [row.name, row.quality].filter(Boolean).join(' · ') };
}

function partCard(row) {
    const card = node('article', '', 'collection-card collection-part');
    const { device, requestDevice, part } = partContext(row);
    const name = partName(row);
    const title = name || t('Pièce détachée', 'Spare part');
    card.append(node('small', device, 'collection-brand'), node('h2', title));
    if (row.quality) card.append(node('p', row.quality, 'collection-details'));
    card.append(node('p', row.in_stock === true ? t('En stock à Morzine', 'In stock in Morzine')
        : usualPartDelay, row.in_stock === true ? 'collection-stock' : 'collection-stock part-delay-label'));
    card.append(partActions(requestDevice, part));
    return card;
}

function render() {
    if (!rows) return;
    const waitingForSearch = repairHome && !search.value.trim() && !byId('part-model').value && !byId('model-search').value.trim();
    status.hidden = waitingForSearch;
    missingPanel.hidden = category !== 'parts' || waitingForSearch;
    if (waitingForSearch) {
        results.replaceChildren();
        more.hidden = true;
        return;
    }
    const words = fold(search.value.trim()).split(/\s+/).filter(Boolean);
    const wantedBrand = brand.value;
    const phones = category === 'phones';
    const localRows = phones ? rows : rows.filter(partFilters.stockMatch);
    const candidates = phones ? localRows : partFilters.filterVariants([...localRows, ...partFilters.supplierRows()]);
    const filtered = candidates.filter(row => {
        if (phones && wantedBrand && fold(catalogueBrand(row)) !== wantedBrand) return false;
        const searchable = fold([catalogueBrand(row), row.model, row.name, category === 'parts' ? partName(row) : '', row.storage, row.color, row.quality, row.grade].join(' '));
        return words.every(word => searchable.includes(word));
    });
    status.textContent = phones
        ? t(filtered.length === 1 ? '1 téléphone' : filtered.length + ' téléphones', filtered.length === 1 ? '1 phone' : filtered.length + ' phones')
        : t(filtered.length === 1 ? '1 pièce' : filtered.length + ' pièces', filtered.length === 1 ? '1 part' : filtered.length + ' parts');
    if (!filtered.length) status.textContent = phones
        ? t('Aucun résultat pour cette recherche.', 'No results for this search.')
        : usualPartDelay;
    if (!phones) {
        const delayed = !filtered.some(row => row.in_stock === true);
        status.classList.add('parts-status');
        status.classList.toggle('parts-delay', delayed);
        if (delayed) status.textContent = usualPartDelay;
        const item = filtered.length === 1 ? partContext(filtered[0]) : null;
        const device = item?.requestDevice || partFilters.device();
        const part = item?.part || [partFilters.partLabel(), search.value.trim()].filter(Boolean).join(' ');
        byId('request-selection').textContent = [device, item ? partName(filtered[0]) : part].filter(Boolean).join(' · ') || t('Votre demande de pièce', 'Your parts enquiry');
        byId('missing-actions').replaceChildren(partActions(device, part));
    }
    const cards = filtered.slice(0, limit).map(phones ? phoneCard : partCard);
    results.replaceChildren(...cards);
    more.hidden = filtered.length <= limit;
}

async function load() {
    const requested = category;
    const sequence = ++requestSequence;
    const selected = brand.value;
    rows = null;
    results.replaceChildren();
    more.hidden = true;
    retry.hidden = true;
    brand.disabled = true;
    search.disabled = true;
    missingPanel.hidden = true;
    status.hidden = false;
    status.classList.remove('parts-status', 'parts-delay');
    status.textContent = t('Chargement du catalogue…', 'Loading the catalogue…');
    try {
        if (!store.has(requested) || Date.now() - store.get(requested).time >= maxAge) {
            const response = await fetch('/api/catalogue?type=' + requested, { headers: { Accept: 'application/json' } });
            if (!response.ok) throw new Error('Stock unavailable');
            const data = await response.json();
            if (requested === 'parts') {
                if (!Array.isArray(data.parts)) throw new Error('Invalid stock');
                if (sequence !== requestSequence) return;
                store.set(requested, { time: Date.now(), list: data.parts });
            } else {
                if (!Array.isArray(data.local) || !Array.isArray(data.partner)) throw new Error('Invalid stock');
                if (sequence !== requestSequence) return;
                store.set(requested, { time: Date.now(), list: [...data.local, ...data.partner.map(row => ({ ...row, partner: true }))] });
            }
        }
        if (sequence !== requestSequence) return;
        rows = store.get(requested).list;
        if (requested === 'parts') {
            partFilters.inventory(rows);
        } else {
            const brands = new Map();
            for (const row of rows) {
                const label = catalogueBrand(row);
                if (label && !brands.has(fold(label))) brands.set(fold(label), label);
            }
            brand.length = 1;
            for (const [key, value] of [...brands].sort((a, b) => a[1].localeCompare(b[1], english ? 'en' : 'fr'))) brand.add(new Option(value, key));
            if (brands.has(selected)) brand.value = selected;
        }
        brand.disabled = false;
        search.disabled = false;
        missingPanel.hidden = category !== 'parts';
        render();
    } catch {
        if (sequence !== requestSequence) return;
        status.textContent = t('Le stock ne peut pas être vérifié actuellement.', 'Stock could not be checked at this time.');
        retry.hidden = false;
    }
}

function section() {
    const next = repairHome || location.hash === '#pieces' ? 'parts' : 'phones';
    if (next === category) return;
    category = next;
    partFilters.activate(next === 'parts');
    limit = pageSize;
    search.value = '';
    brand.length = 1;
    search.placeholder = next === 'phones' ? t('Modèle, capacité, couleur…', 'Model, capacity, colour…')
        : t('Appareil ou nom de la pièce', 'Device or part name');
    for (const link of document.querySelectorAll('[data-section]')) {
        if (link.dataset.section === next) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    }
    if (!repairHome) document.querySelector('.lang-switch').hash = next === 'parts' ? 'pieces' : 'telephones';
    load();
}

for (const [control, event] of [[search, 'input'], [brand, 'change']]) {
    control.addEventListener(event, () => {
        if (category === 'parts' && control === brand) partFilters.brandChanged();
        limit = pageSize; render();
    });
}
more.addEventListener('click', () => {
    const firstNew = results.children.length;
    limit += pageSize;
    render();
    const heading = results.children[firstNew]?.querySelector('h2');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
});
retry.addEventListener('click', load);
window.addEventListener('hashchange', section);
document.addEventListener('visibilitychange', () => {
    const cached = store.get(category);
    if (!document.hidden && cached && Date.now() - cached.time >= maxAge) load();
});
section();
