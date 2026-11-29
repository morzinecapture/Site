export function mountSearch(container, t) {
    container.innerHTML = `
<div class="collection-filters">
    <label for="catalogue-brand">${t('Marque', 'Brand')}
        <select id="catalogue-brand"><option value="">${t('Toutes les marques', 'All brands')}</option></select>
    </label>
    <label id="custom-brand-wrap" for="part-custom-brand" hidden>${t('Nom de la marque', 'Brand name')}
        <input id="part-custom-brand" maxlength="50">
    </label>
    <label data-part-filter for="model-search" hidden>${t('Rechercher un modèle', 'Search for a model')}
        <input id="model-search" type="search" maxlength="100" placeholder="${t('Ex. iPhone 15, Galaxy A53…', 'E.g. iPhone 15, Galaxy A53…')}">
    </label>
    <label data-part-filter for="part-model" hidden>${t('Modèle', 'Model')}
        <select id="part-model"></select>
    </label>
    <label data-part-filter for="part-type" hidden>${t('Pièce', 'Part')}
        <select id="part-type"></select>
    </label>
    <label id="part-variant-wrap" for="part-variant" hidden>${t('Référence ou variante', 'Part option')}
        <select id="part-variant"></select>
    </label>
    <label for="catalogue-search">${t('Rechercher', 'Search')}
        <input id="catalogue-search" type="search" maxlength="120" placeholder="${t('Modèle, capacité, couleur…', 'Model, capacity, colour…')}">
    </label>
</div>
<p id="catalogue-status" role="status" aria-live="polite"></p>
<aside id="catalogue-missing" class="collection-missing" aria-label="${t('Demande de pièce', 'Parts enquiry')}" hidden>
    <div class="request-summary">
        <h2 id="request-selection"></h2>
        <p>${t('L’atelier vous confirme le prix et le délai.', 'The workshop will confirm the price and lead time.')}</p>
    </div>
    <div id="missing-actions"></div>
</aside>
<p id="part-source-note" role="status" hidden></p>
<button id="part-source-retry" type="button" class="collection-link" hidden>${t('Réessayer', 'Try again')}</button>
<button id="catalogue-retry" class="collection-link" type="button" hidden>${t('Réessayer', 'Try again')}</button>
<div id="catalogue-results" class="collection-grid"></div>
<button id="catalogue-more" type="button" class="btn-outline collection-more" hidden>${t('Afficher plus', 'Show more')}</button>
    `;
}
