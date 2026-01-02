const express = require('express');
const router = express.Router();
const { triggerGapAnalysisWebhook } = require('../controllers/n8n.controller');

/**
 * @route   POST /api/n8n/gap-analysis
 * @desc    Proxy endpoint for n8n GAP Analysis webhook
 * @access  Private
 */
router.post('/gap-analysis', triggerGapAnalysisWebhook);

module.exports = router;
