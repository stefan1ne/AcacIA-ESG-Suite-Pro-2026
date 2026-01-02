const ActionPlan = require('../models/actionPlan.model.js');
const User = require('../models/user.model.js');
const axios = require('axios');


const getCompanyIdForUser = (req) => {
    if (req.user.role === 'company') {
        return req.user._id;
    }
    if (req.user.role === 'consultant') {
        return req.query.companyId;
    }
    return null;
}

// @desc    Save or Update an action plan (called from n8n workflow)
// @route   POST /api/action-plans
// @access  Private (via n8n webhook, no auth required for internal)
exports.createOrUpdateActionPlan = async (req, res) => {
    let { companyId, gapAnalysisId, companyType, items, summary } = req.body;
    
    if (!companyId || !items || !Array.isArray(items)) {
        return res.status(400).json({ 
            success: false,
            message: 'Missing required fields: companyId and items array are required.' 
        });
    }

    try {
        // Convert summary from string to object if needed
        if (typeof summary === 'string') {
            try {
                summary = JSON.parse(summary);
            } catch (e) {
                // If it's not JSON, create an object with the text
                summary = { text: summary };
            }
        }

        console.log('💾 Creating/Updating Action Plan for companyId:', companyId);
        console.log('   Items count:', items.length);
        console.log('   Summary type:', typeof summary, 'Keys:', summary ? Object.keys(summary) : 'empty');

        // Trasforma gli items da formato n8n a formato ActionPlan
        const transformedItems = items.map(item => ({
            title: item.title || 'Untitled Action',
            description: item.description || '',
            dueDate: new Date(item.dueDate),
            priority: item.priority || 'medium',
            status: item.status || 'todo',
            category: item.category,
            timeline: item.timeline,
            expectedImpact: item.expectedImpact,
            resources: item.resources || item.estimatedBudget,
            kpi: item.kpi,
            // Nuovi campi
            responsibleRole: item.responsibleRole,
            successMetrics: item.successMetrics || [],
            estimatedBudget: item.estimatedBudget,
            gapReference: item.gapReference,
            notes: item.notes,
            linkedDocuments: []
        }));

        // Cerca se esiste già un Action Plan per questa company
        let actionPlan = await ActionPlan.findOne({ companyId });
        
        if (actionPlan) {
            // UPDATE: aggiorna il piano esistente
            console.log('📝 Updating existing Action Plan:', actionPlan._id);
            actionPlan.items = transformedItems;
            actionPlan.summary = summary || actionPlan.summary;
            actionPlan.gapAnalysisId = gapAnalysisId || actionPlan.gapAnalysisId;
            actionPlan.companyType = companyType || actionPlan.companyType;
            actionPlan.status = 'draft'; // Reset a draft dopo rigenerazione
        } else {
            // CREATE: crea un nuovo Action Plan
            console.log('✨ Creating new Action Plan for company:', companyId);
            actionPlan = new ActionPlan({
                companyId,
                gapAnalysisId,
                companyType,
                items: transformedItems,
                summary: summary || {},
                status: 'draft'
            });
        }

        await actionPlan.save();
        
        console.log('✅ Action Plan saved successfully:', actionPlan._id);
        
        res.status(actionPlan ? 200 : 201).json({
            success: true,
            message: actionPlan ? 'Action Plan updated successfully' : 'Action Plan created successfully',
            actionPlan: actionPlan
        });
    } catch (error) {
        console.error('❌ Error creating/updating Action Plan:', error.message);
        res.status(500).json({ 
            success: false,
            message: 'Failed to save Action Plan',
            error: error.message 
        });
    }
};

// @desc    Get action plan for a company
// @route   GET /api/action-plans
// @access  Private (Consultant, Company)
exports.getActionPlan = async (req, res) => {
    const companyId = getCompanyIdForUser(req);
    if (!companyId) return res.status(400).json({ message: 'Company ID is required for this role.' });

    try {
        const plan = await ActionPlan.findOne({ companyId });
        if (!plan) return res.status(404).json({ message: 'Action plan not found.' });
        
        // Security check: consultant can only access their own companies
        if (req.user.role === 'consultant') {
            const company = await User.findById(companyId);
            if (!company || company.consultantId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: 'Not authorized to view this company\'s plan.' });
            }
        }
        
        // Companies can only see approved plans
        if (req.user.role === 'company' && plan.status !== 'approved') {
            return res.status(403).json({ message: 'Action plan is not yet approved.' });
        }
        
        res.json(plan);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Update status of an action item
// @route   PUT /api/action-plans/items/:itemId
// @access  Private (Company)
exports.updateActionItemStatus = async (req, res) => {
    try {
        const plan = await ActionPlan.findOne({ companyId: req.user._id });
        if (!plan) return res.status(404).json({ message: 'Action plan not found.' });

        const item = plan.items.id(req.params.itemId);
        if (!item) return res.status(404).json({ message: 'Action item not found.' });

        item.status = req.body.status; // status should be validated: 'todo', 'in_progress', 'done'
        await plan.save();
        res.json(plan);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Approve an action plan
// @route   PUT /api/action-plans/approve
// @access  Private (Consultant)
exports.approveActionPlan = async (req, res) => {
    const planId = req.params.id;
    if (!planId) return res.status(400).json({ message: 'Plan ID is required.' });

    try {
        const plan = await ActionPlan.findById(planId);
        if (!plan) return res.status(404).json({ message: 'Action plan not found.' });
        
        // Security check: consultant can only approve their own companies
        const company = await User.findById(plan.companyId);
        if (!company || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to approve this plan.' });
        }

        plan.status = 'approved';
        await plan.save();
        res.json(plan);
    } catch (error) {
        res.status(500).json({ message: 'Server error', error: error.message });
    }
};


// @desc    Trigger generation of an action plan via n8n
// @route   POST /api/action-plans/generate-ai
// @access  Private (Consultant)
exports.generateActionPlanWithAI = async (req, res) => {
    const { companyId } = req.body;
    
    // Security check
    const company = await User.findById(companyId);
    if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not authorized for this company.' });
    }

    // Use environment-based webhook URL (test or production)
    const webhookUrl = process.env.N8N_ACTION_PLAN_WEBHOOK_URL || 
        'http://n8n:5678/webhook-test/generate-action-plan';
    
    if (!webhookUrl) {
        console.error("N8N_ACTION_PLAN_WEBHOOK_URL not set.");
        return res.status(500).json({ message: "AI generation service is not configured." });
    }

    try {
        console.log('🔗 Triggering Action Plan generation in n8n (async):', webhookUrl);
        console.log('📦 Payload:', JSON.stringify({ companyId, companyType: company.companyType }, null, 2));

        // ===== FIRE-AND-FORGET (ASYNC) =====
        // Non aspettiamo che n8n finisca - rispondiamo immediatamente al client
        // Il client farà polling per verificare quando è pronto
        axios.post(webhookUrl, {
            companyId: companyId,
            companyType: company.companyType, // Pass company type to AI
            triggeredBy: req.user.email,
        }, {
            timeout: 30000 // 30 secondi timeout per inviare la richiesta
        }).then(() => {
            console.log('✅ n8n Action Plan generation started in background');
        }).catch(error => {
            console.error('❌ Error triggering n8n:', error.message);
        });

        // Rispondi immediatamente al client con status 202 (Accepted)
        res.status(202).json({
            success: true,
            message: 'Action Plan generation started. Please check back in a moment.',
            companyId: companyId,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('❌ Error in Action Plan generation:', error.message);
        
        res.status(500).json({
            success: false,
            message: 'Failed to start Action Plan generation',
            error: error.message
        });
    }
};

// @desc    Reopen an action plan
// @route   PUT /api/action-plans/:id/reopen
// @access  Private (Consultant)
exports.reopenActionPlan = async (req, res) => {
    try {
        const plan = await ActionPlan.findById(req.params.id);
        if (!plan) return res.status(404).json({ message: 'Action plan not found.' });
        
        // Security check
        const company = await User.findById(plan.companyId);
        if (!company || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized for this action plan.' });
        }
        
        plan.status = 'draft';
        await plan.save();
        res.json(plan);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Update an entire action plan
// @route   PUT /api/action-plans/:id
// @access  Private (Consultant)
exports.updateActionPlan = async (req, res) => {
    try {
        const plan = await ActionPlan.findById(req.params.id);
        if (!plan) return res.status(404).json({ message: 'Action plan not found.' });
        
        // Security check
        const company = await User.findById(plan.companyId);
        if (!company || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized for this action plan.' });
        }
        
        // Update the plan with provided data
        if (req.body.items) plan.items = req.body.items;
        if (req.body.status) plan.status = req.body.status;
        
        await plan.save();
        res.json(plan);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Update a specific action item
// @route   PUT /api/action-plans/:id/items/:itemId
// @access  Private (Consultant, Company)
exports.updateActionItem = async (req, res) => {
    try {
        const plan = await ActionPlan.findById(req.params.id);
        if (!plan) return res.status(404).json({ message: 'Action plan not found.' });
        
        // Security check
        const companyId = plan.companyId.toString();
        if (req.user.role === 'company' && req.user._id.toString() !== companyId) {
            return res.status(403).json({ message: 'Not authorized for this action plan.' });
        }
        if (req.user.role === 'consultant') {
            const company = await User.findById(companyId);
            if (!company || company.consultantId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: 'Not authorized for this action plan.' });
            }
        }
        
        const item = plan.items.id(req.params.itemId);
        if (!item) return res.status(404).json({ message: 'Action item not found.' });
        
        // Update item properties
        if (req.body.status) item.status = req.body.status;
        if (req.body.notes) item.notes = req.body.notes;
        if (req.body.linkedDocuments) item.linkedDocuments = req.body.linkedDocuments;
        if (req.body.title) item.title = req.body.title;
        if (req.body.description) item.description = req.body.description;
        if (req.body.priority) item.priority = req.body.priority;
        if (req.body.dueDate) item.dueDate = req.body.dueDate;
        
        await plan.save();
        res.json(plan);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};