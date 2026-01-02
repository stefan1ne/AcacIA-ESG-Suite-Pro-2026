
const mongoose = require('mongoose');

const ReportSchema = new mongoose.Schema({
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
        type: String,
        enum: ['sustainability', 'impact'],
        required: true,
    },
    status: {
        type: String,
        enum: ['draft', 'approved'],
        default: 'draft',
    },
    url: { type: String }, // URL to the generated PDF file
    content: { type: String, default: '' },
}, { timestamps: { createdAt: 'generatedAt' } });

module.exports = mongoose.model('Report', ReportSchema);
