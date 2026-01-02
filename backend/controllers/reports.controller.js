const Report = require('../models/report.model');
const User = require('../models/user.model');
const axios = require('axios');

// @desc    Get reports for a company
// @route   GET /api/reports
// @access  Private
exports.getReports = async (req, res) => {
    let companyId;
    if (req.user.role === 'company' || req.user.role === 'auditor') {
        companyId = req.user.role === 'company' ? req.user._id : req.query.companyId;
    } else if (req.user.role === 'consultant') {
        companyId = req.query.companyId;
    }

    if (!companyId) {
        return res.status(400).json({ message: 'Company ID is required.' });
    }

    try {
        const company = await User.findById(companyId);
        if (!company) return res.status(404).json({ message: "Company not found." });

        if (req.user.role !== 'company' && (!company.consultantId || company.consultantId.toString() !== req.user.consultantId?.toString())) {
             // A better check would be to link auditors to companies
             // For now, let's assume consultants can see reports of their companies
            if(req.user.role === 'consultant' && company.consultantId.toString() !== req.user._id.toString()) {
               return res.status(403).json({ message: 'Not authorized to view these reports.' });
            }
        }
        
        let query = { companyId };
        if (req.user.role === 'company') {
            query.status = 'approved';
        }
        
        const reports = await Report.find(query).sort({ generatedAt: -1 });
        res.json(reports);

    } catch (error) {
        res.status(500).json({ message: "Server error" });
    }
};

// @desc    Trigger AI report generation
// @route   POST /api/reports/generate-ai
// @access  Private (Consultant)
exports.generateReport = async (req, res) => {
    const { companyId, type, withAI } = req.body;

    const company = await User.findById(companyId);
    if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not authorized for this company.' });
    }

    const webhookUrl = process.env.N8N_REPORT_WEBHOOK_URL;
     if (withAI && !webhookUrl) {
        console.error("N8N_REPORT_WEBHOOK_URL not set.");
        return res.status(500).json({ message: "AI generation service is not configured." });
    }
    
    // For now, we simulate both standard and AI generation as async jobs
    console.log(`Triggering ${withAI ? 'AI' : 'standard'} report generation for company ${companyId}`);

    if (withAI) {
         axios.post(webhookUrl, {
            companyId,
            type,
            companyType: company.companyType, // Pass company type to AI
            withAI,
            triggeredBy: req.user.email,
        }).catch(err => {
            console.error(`Error triggering n8n report webhook for company ${companyId}:`, err.message);
        });
    } else {
        // In a real scenario, standard generation might also be a background job
        // To keep it simple, we simulate it here too
         setTimeout(async () => {
            await Report.create({ companyId, type, status: 'draft', content: `# Standard ${type} Report\n\nGenerated on ${new Date().toLocaleDateString()}` });
        }, 5000);
    }
    
    res.status(202).json({ message: 'Report generation process started.' });
};

// @desc    Approve a report
// @route   PUT /api/reports/:id/approve
// @access  Private (Consultant)
exports.approveReport = async (req, res) => {
    try {
        const report = await Report.findById(req.params.id);
        if (!report) return res.status(404).json({ message: 'Report not found.' });

        const company = await User.findById(report.companyId);
        if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to approve this report.' });
        }

        report.status = 'approved';
        // Here you would generate the final PDF and set the `url` field
        report.url = `https://storage.cloud.google.com/esg-suite-documents/final-report-${report._id}.pdf`;
        await report.save();
        res.json(report);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Update report content
// @route   PUT /api/reports/:id
// @access  Private (Consultant)
exports.updateReport = async (req, res) => {
    const { content } = req.body;
    try {
        const report = await Report.findById(req.params.id);
        if (!report) return res.status(404).json({ message: 'Report not found.' });
        
        if (report.status !== 'draft') {
            return res.status(400).json({ message: 'Can only edit reports in draft status.'});
        }

        const company = await User.findById(report.companyId);
        if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to edit this report.' });
        }
        
        report.content = content;
        await report.save();
        res.json(report);

    } catch(error) {
        res.status(500).json({ message: 'Server error' });
    }
};