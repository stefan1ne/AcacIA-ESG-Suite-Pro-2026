const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const connectDB = require('./config/db');
const CacheInitializer = require('./config/cacheInitializer');
const CachePerformanceMiddleware = require('./middleware/cachePerformance.middleware');
const { handleWebhook } = require('./controllers/payment.controller');

// Load env vars
dotenv.config();

// Connect to database
connectDB();

const app = express();

// === CACHE INITIALIZATION ===
// Initialize cache system (Redis + pre-warming)
(async () => {
  try {
    await CacheInitializer.initialize();
  } catch (error) {
    console.error('⚠️ Cache initialization warning (non-blocking):', error.message);
  }
})();

// Stripe webhook must be before express.json()
app.post('/api/payments/webhook', express.raw({type: 'application/json'}), handleWebhook);


// Middlewares
app.use(cors()); // Enable CORS
app.use(helmet()); // Add security headers
app.use(express.json()); // Body parser for JSON

// === CACHE MONITORING ===
app.use(CachePerformanceMiddleware.monitor());
app.use(CachePerformanceMiddleware.logSlowQueries(500)); // Log queries > 500ms

// Logger for development, but not for testing environments
if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
}

// Serve static files from the configurable 'uploads' directory
const uploadDir = process.env.UPLOAD_BASE_DIR || 'uploads';
app.use('/uploads', express.static(path.join(__dirname, uploadDir)));

// Define Routes
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/users', require('./routes/users.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/companies', require('./routes/companies.routes'));
app.use('/api/documents', require('./routes/documents.routes'));
app.use('/api/audit', require('./routes/audit.routes'));
app.use('/api/action-plans', require('./routes/actionPlans.routes'));
app.use('/api/reports', require('./routes/reports.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/gap-analyses', require('./routes/gapAnalysis.routes'));
app.use('/api/n8n', require('./routes/n8n.routes'));
app.use('/api/kb', require('./routes/kb.routes'));

// === CACHE MANAGEMENT ENDPOINTS ===
app.get('/api/cache/health', CachePerformanceMiddleware.statsEndpoint());
app.post('/api/cache/reset', CachePerformanceMiddleware.resetCacheEndpoint());

// === PUBLIC CACHE TESTING ENDPOINTS ===
const { searchKBWithCache, getDualSearchContext, getCacheStats } = require('./controllers/documents.controller');
app.get('/api/test/kb/search', searchKBWithCache);
app.post('/api/test/context/dual-search', getDualSearchContext);
app.get('/api/test/cache/stats', getCacheStats);

// Simple route for health check
app.get('/', (req, res) => res.send('ESG Suite API Running'));

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => console.log(`Server started on port ${PORT}`));

// Export app for testing purposes
module.exports = app;