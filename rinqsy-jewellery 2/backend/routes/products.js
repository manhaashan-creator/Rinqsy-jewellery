const router = require('express').Router();
const Product = require('../models/Product');
const auth = require('../middleware/auth');
const { ensureCatalogSeeded, toStorefrontProduct } = require('../services/catalog');

router.get('/', async (req, res) => {
    try {
        await ensureCatalogSeeded();
        const products = await Product.find().sort({ sortOrder: 1 }).lean();
        return res.json(products.map(toStorefrontProduct));
    } catch (error) {
        console.error(`Product catalogue could not be loaded: ${error.message}`);
        return res.status(503).json({ message: 'Live product inventory is temporarily unavailable.' });
    }
});

router.get('/admin', auth(['admin']), async (req, res) => {
    try {
        await ensureCatalogSeeded();
        const products = await Product.find().sort({ sortOrder: 1 }).lean();
        return res.json(products.map(toStorefrontProduct));
    } catch (error) {
        console.error(`Admin inventory could not be loaded: ${error.message}`);
        return res.status(500).json({ message: 'Unable to load inventory.' });
    }
});

router.patch('/:productId/stock', auth(['admin']), async (req, res) => {
    const stock = req.body?.stock;
    if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({ message: 'Stock must be a whole number greater than or equal to zero.' });
    }

    try {
        await ensureCatalogSeeded();
        const product = await Product.findOneAndUpdate(
            { productId: req.params.productId },
            { $set: { stock } },
            { returnDocument: 'after', runValidators: true }
        ).lean();
        if (!product) return res.status(404).json({ message: 'Product not found.' });
        return res.json(toStorefrontProduct(product));
    } catch (error) {
        console.error(`Inventory update failed: ${error.message}`);
        return res.status(500).json({ message: 'Unable to update inventory.' });
    }
});

module.exports = router;
