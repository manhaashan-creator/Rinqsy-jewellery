const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Product = require('../models/Product');

let seedPromise;

function readCatalog() {
    const catalogPath = path.resolve(__dirname, '../../frontend/js/products.js');
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(catalogPath, 'utf8'), sandbox, {
        filename: catalogPath,
        timeout: 1000
    });

    const products = sandbox.window.RINQSY_PRODUCTS;
    if (!Array.isArray(products) || !products.length) {
        throw new Error('The storefront product catalogue is empty or invalid.');
    }
    return products;
}

async function ensureCatalogSeeded() {
    if (!seedPromise) {
        seedPromise = (async () => {
            const products = readCatalog();
            await Product.bulkWrite(products.map((product, sortOrder) => ({
                updateOne: {
                    filter: { productId: product.id },
                    update: {
                        $set: {
                            name: product.name,
                            category: product.category,
                            price: product.price,
                            oldPrice: product.oldPrice ?? null,
                            tag: product.tag || '',
                            discountPercent: product.discountPercent || 0,
                            saleFeatured: Boolean(product.saleFeatured),
                            image: product.image,
                            description: product.description || '',
                            sortOrder
                        },
                        $setOnInsert: { productId: product.id, stock: product.stock }
                    },
                    upsert: true
                }
            })));
        })().catch(error => {
            seedPromise = null;
            throw error;
        });
    }
    await seedPromise;
}

function toStorefrontProduct(product) {
    return {
        id: product.productId,
        name: product.name,
        category: product.category,
        price: product.price,
        oldPrice: product.oldPrice,
        tag: product.tag,
        discountPercent: product.discountPercent,
        saleFeatured: product.saleFeatured,
        image: product.image,
        description: product.description,
        stock: product.stock
    };
}

module.exports = { ensureCatalogSeeded, readCatalog, toStorefrontProduct };
