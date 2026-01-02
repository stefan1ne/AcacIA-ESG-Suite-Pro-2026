
const express = require('express');
const { 
    createOrUpdateActionPlan,
    getActionPlan, 
    updateActionItemStatus, 
    approveActionPlan, 
    generateActionPlanWithAI,
    reopenActionPlan,
    updateActionPlan,
    updateActionItem
} = require('../controllers/actionPlans.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// POST route: Create or Update Action Plan (called from n8n workflow)
// This endpoint is called by n8n after generating the action plan
// IMPORTANT: No authentication required for n8n internal calls
router.post('/', createOrUpdateActionPlan);

// All other routes require authentication
router.use(protect);

// Routes for both Consultant and Company
router.get('/', getActionPlan); // companyId will be inferred from user or passed in query

// Route for Company to update task status
router.put('/items/:itemId', authorize('company'), updateActionItemStatus);

// Routes for Consultant
router.post('/generate', authorize('consultant'), generateActionPlanWithAI);
router.post('/generate-ai', authorize('consultant'), generateActionPlanWithAI);
router.put('/approve', authorize('consultant'), approveActionPlan);
router.put('/:id/approve', authorize('consultant'), approveActionPlan);
router.put('/:id/reopen', authorize('consultant'), reopenActionPlan);
router.put('/:id', authorize('consultant'), updateActionPlan);
router.put('/:id/items/:itemId', updateActionItem);

module.exports = router;
