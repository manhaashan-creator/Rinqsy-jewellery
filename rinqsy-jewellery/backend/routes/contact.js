const router = require('express').Router();
const sendContactEmail = require('../services/contact-email');

router.post('/', async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const message = String(req.body?.message || '').trim();

    if (!name || !email || !message) {
        return res.status(400).json({
            message: 'Please enter your name, email address and message.'
        });
    }
    if (name.length > 100) {
        return res.status(400).json({ message: 'Please keep your name under 100 characters.' });
    }
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (message.length > 5000) {
        return res.status(400).json({ message: 'Please keep your message under 5,000 characters.' });
    }

    try {
        await sendContactEmail({ name, email, message });
        return res.status(200).json({
            message: 'Thank you! Your enquiry was sent successfully.'
        });
    } catch (error) {
        console.error(`Contact email failed: ${error.code || error.message}`);
        return res.status(503).json({
            message: 'Oops! We could not send your enquiry this time. Please try again soon.'
        });
    }
});

module.exports = router;
