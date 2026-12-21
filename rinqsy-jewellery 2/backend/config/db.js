const mongoose = require('mongoose');
async function connectDB() {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/rinqsy_jewellery';

    if (!process.env.MONGODB_URI) {
        console.warn('MONGODB_URI is missing. Using the default local Rinqsy database.');
    }

    try {
        await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 5000
        });
        console.log('MongoDB connected');
        return true;
    } catch (error) {
        console.warn(`MongoDB unavailable: ${error.message}`);
        console.warn('Storefront preview will continue; database features will be unavailable.');
        return false;
    }
}
module.exports=connectDB;
