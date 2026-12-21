const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    productId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    oldPrice: { type: Number, default: null },
    tag: { type: String, default: '' },
    discountPercent: { type: Number, default: 0 },
    saleFeatured: { type: Boolean, default: false },
    image: { type: String, required: true },
    description: { type: String, default: '' },
    stock: { type: Number, required: true, min: 0, validate: Number.isInteger },
    sortOrder: { type: Number, required: true, min: 0 }
}, { timestamps: true });

module.exports = mongoose.model('Product', schema);
