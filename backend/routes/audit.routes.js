
const express = require('express');
const { getOrCreateAudit, updateAudit, approveAudit, requestAuditChanges, reopenAudit, getAuditById } = require('../controllers/audit.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// Public endpoint for n8n - MUST be BEFORE protect middleware
router.get('/by-id/:auditId', getAuditById);

// All other routes are protected
router.use(protect);

router.get('/', authorize('company', 'consultant'), getOrCreateAudit);
router.put('/', authorize('company'), updateAudit);
router.put('/approve', authorize('consultant'), approveAudit);
router.put('/request-changes', authorize('consultant'), requestAuditChanges);
router.put('/reopen', authorize('consultant'), reopenAudit);


module.exports = router;
