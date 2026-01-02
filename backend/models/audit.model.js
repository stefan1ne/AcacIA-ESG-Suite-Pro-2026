
const mongoose = require('mongoose');

const QuestionSchema = new mongoose.Schema({
    id: { type: String, required: true },
    category: { type: String, required: true },
    text: {
        en: { type: String, required: true },
        it: { type: String, required: true },
    },
    answer: { type: String, default: '' },
}, { _id: false });

const AuditSchema = new mongoose.Schema({
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    status: {
        type: String,
        enum: ['not_started', 'in_progress', 'completed', 'needs_revision'],
        default: 'not_started',
    },
    dueDate: { type: Date },
    questions: [QuestionSchema],
    revisionComments: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Audit', AuditSchema);