const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const connectDB = require('./config/db');
const Coupon = require('./models/couponModel');
const Cart = require('./models/cartModel');
const productRoutes = require('./routes/productRoutes');
const authRoutes = require('./routes/authRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const couponRoutes = require('./routes/couponRoutes');
const contactRoutes = require('./routes/contactRoutes');
const searchHistoryRoutes = require('./routes/searchHistoryRoutes');
const { migrateUserEmailKeys, seedAdmin } = require('./controllers/authController');
const { expirePendingBakongOrders } = require('./controllers/orderController');

dotenv.config();

const app = express();
if (process.env.RENDER === 'true') app.set('trust proxy', 1);

const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const getAllowedOrigins = (env = process.env) => {
  const isProduction = env.NODE_ENV === 'production' || env.RENDER === 'true';
  const configuredOrigins = (env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin && (!isProduction || !localOrigins.includes(origin)));
  return new Set([...(!isProduction ? localOrigins : []), ...configuredOrigins]);
};
const allowedOrigins = getAllowedOrigins();

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error('This origin is not allowed by CORS.'));
  },
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Cart-Token'],
}));
app.use(express.json({ limit: '6mb' }));

app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/search-history', searchHistoryRoutes);

app.get('/', (_req, res) => res.send('PHONE KH API is running...'));
app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found.' }));
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.name === 'ValidationError') return res.status(400).json({ message: error.message });
  if (error.name === 'CastError') return res.status(404).json({ message: 'Requested record was not found.' });
  if (error.status) return res.status(error.status).json({ message: error.message });
  res.status(500).json({ message: 'An unexpected server error occurred.' });
});

const initializeDatabase = async () => {
  await connectDB();
  await migrateUserEmailKeys();
  await Cart.updateMany({ user: { $type: 'objectId' } }, { $unset: { expiresAt: 1 } });
  await Coupon.updateOne(
    { code: 'PHONE10' },
    { $setOnInsert: { code: 'PHONE10', discountPercent: 10, active: true } },
    { upsert: true }
  );
  await seedAdmin();
  await expirePendingBakongOrders();
};

if (require.main === module) {
  initializeDatabase()
    .then(() => {
      const port = process.env.PORT || 5000;
      app.listen(port, () => console.log(`Server running on port ${port}`));
      const expiryInterval = setInterval(() => {
        expirePendingBakongOrders().catch((error) => console.error('Unable to expire pending Bakong orders:', error));
      }, 60_000);
      expiryInterval.unref();
    })
    .catch((error) => {
      console.error(`Unable to initialize PHONE KH API: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { app, getAllowedOrigins, initializeDatabase };
