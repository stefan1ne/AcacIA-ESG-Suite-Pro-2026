
const express = require('express');
const { getReports, generateReport, approveReport, updateReport } = require('../controllers/reports.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(protect);

router.get('/', authorize('company', 'consultant', 'auditor'), getReports);

router.put('/:id', authorize('consultant'), updateReport);

router.put('/:id/approve', authorize('consultant'), approveReport);

router.post('/generate-ai', authorize('consultant'), generateReport);


module.exports = router;
