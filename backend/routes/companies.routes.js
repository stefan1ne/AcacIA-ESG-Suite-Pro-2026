
const express = require('express');
const { getMyCompanies, activateCompany } = require('../controllers/companies.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// All routes in this file are for consultants
router.use(protect, authorize('consultant'));

router.get('/', getMyCompanies);
router.post('/activate', activateCompany);

module.exports = router;