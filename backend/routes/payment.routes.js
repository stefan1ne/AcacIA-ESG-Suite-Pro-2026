const express = require('express');
const { createCheckoutSession } = require('../controllers/payment.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// This route is only for consultants to initiate payments
router.post('/create-checkout-session', protect, authorize('consultant'), createCheckoutSession);

module.exports = router;