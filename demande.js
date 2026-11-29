const english = document.documentElement.lang === 'en';
const t = (fr, en) => english ? en : fr;
const field = id => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const action = params.get('action') === 'part_order' ? 'part_order' : 'appointment_request';
const ordering = action === 'part_order';
const form = field('workshop-request');
const controls = form.querySelector('fieldset');
const status = field('request-status');
const submit = field('submit-request');
let submitting = false;

document.querySelector('.lang-switch').hash = location.hash;
field('device').value = (params.get('device') || '').trim().slice(0, 160);
field('part').value = (params.get('part') || '').trim().slice(0, 160);
field('part').required = ordering;
const title = ordering ? t('Commander une pièce', 'Order a spare part') : t('Demander un rendez-vous', 'Request an appointment');
field('request-title').textContent = title;
document.title = title + ' · Morzine Capture';
if (ordering) {
    field('part-label').textContent = t('Pièce à commander', 'Part to order');
    field('request-intro').textContent = t('L’atelier vous confirme la disponibilité, le prix et le délai avant la commande.',
        'The workshop will confirm availability, price and lead time before placing the order.');
}
const buttonText = ordering ? t('Envoyer ma demande de commande', 'Send my parts request')
    : t('Demander mon rendez-vous', 'Request my appointment');
submit.textContent = buttonText;

function confirmReceipt(reference) {
    form.hidden = true;
    status.textContent = (ordering ? t('Votre demande de commande a été reçue.', 'Your parts request has been received.')
        : t('Votre demande de rendez-vous a été reçue.', 'Your appointment request has been received.'))
        + t(' Votre référence est ', ' Your reference is ') + reference + '.';
    status.focus();
}

const saved = history.state?.morzineRequest;
const validReference = value => typeof value === 'string' && /^MC-[A-Z0-9-]{8,64}$/.test(value);
if (saved?.intent === location.hash && validReference(saved.reference)) confirmReceipt(saved.reference);
else controls.disabled = false;

// Browser history retains only a salted digest and an opaque ID so a retry after a lost
// response or a page reload can reuse the request. Contact details stay in the form.
async function requestId(payload) {
    const attempt = history.state?.morzineRequest;
    const id = attempt?.id || crypto.randomUUID();
    async function digest(salt) {
        const data = new TextEncoder().encode(salt + JSON.stringify(payload));
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), b => b.toString(16).padStart(2, '0')).join('');
    }
    let key = id;
    let fingerprint = await digest(key);
    if (attempt?.id && attempt.fingerprint !== fingerprint) {
        key = crypto.randomUUID();
        fingerprint = await digest(key);
    }
    history.replaceState({ ...history.state, morzineRequest: { id: key, fingerprint, intent: location.hash } }, '');
    return key;
}

form.addEventListener('input', event => {
    event.target.setCustomValidity('');
    field('phone').setCustomValidity('');
    status.textContent = '';
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    const value = id => field(id).value.trim();
    const name = value('name');
    const phone = value('phone');
    const email = value('email');
    if (name.length < 2) field('name').setCustomValidity(t('Indiquez votre nom.', 'Enter your name.'));
    if (!value('device')) field('device').setCustomValidity(t('Indiquez l’appareil concerné.', 'Enter your device or model.'));
    if (ordering && !value('part')) field('part').setCustomValidity(t('Indiquez la pièce recherchée.', 'Enter the part you need.'));
    if (!phone && !email) field('phone').setCustomValidity(t('Indiquez votre téléphone ou votre e-mail.', 'Enter a phone number or an email address.'));
    else if (phone && !/^[+\d][\d ().-]{5,29}$/.test(phone)) field('phone').setCustomValidity(t('Vérifiez votre numéro de téléphone.', 'Check your phone number.'));
    if (!form.reportValidity()) return;
    const payload = {
        action, contact: { name, ...(email ? { email } : {}), ...(phone ? { phone } : {}) },
        device: value('device'), part: value('part'), message: value('message'),
    };
    submitting = true;
    controls.disabled = true;
    submit.textContent = t('Envoi en cours…', 'Sending…');
    status.textContent = '';
    try {
        const id = await requestId(payload);
        const response = await fetch('/api/demandes', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ ...payload, requestId: id }), signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) {
            if (response.status === 429) status.textContent = t('Trop de demandes. Réessayez dans quelques minutes.', 'Too many requests. Please try again in a few minutes.');
            else if (response.status === 400) status.textContent = t('Vérifiez les informations du formulaire, puis réessayez.', 'Check the form details and try again.');
            else if (response.status === 409) {
                history.replaceState({ ...history.state, morzineRequest: null }, '');
                status.textContent = t('Les informations ont changé. Vérifiez votre demande avant de la renvoyer.', 'The details have changed. Check your request before sending again.');
            }
            else throw new Error('Unavailable');
            return;
        }
        const { reference } = await response.json();
        if (!validReference(reference)) throw new Error('No receipt');
        history.replaceState({ ...history.state, morzineRequest: { intent: location.hash, reference } }, '');
        form.reset();
        confirmReceipt(reference);
    } catch {
        status.textContent = t('L’envoi n’a pas pu être confirmé. Réessayez avec les mêmes informations pour retrouver votre demande.',
            'Your request could not be confirmed. Try again with the same details to retrieve your request.');
    } finally {
        submitting = false;
        if (!form.hidden) {
            controls.disabled = false;
            submit.textContent = buttonText;
        }
    }
});

// An explicit navigation to another type of request in this document starts its form.
window.addEventListener('hashchange', () => location.reload());
