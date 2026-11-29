// Carry the selected product into the workshop's existing enquiry form.
if (location.hash === '#contact') {
    const message = document.querySelector('.contact-form textarea[name="message"]');
    try {
        const intent = sessionStorage.getItem('morzine-catalogue-intent');
        if (intent && message && !message.value) {
            message.value = intent.slice(0, 1500);
        }
        sessionStorage.removeItem('morzine-catalogue-intent');
    } catch {
        // The contact form remains editable when browser storage is unavailable.
    }
}
