
const mongoose = require('mongoose');

const ChunkSchema = new mongoose.Schema({
    text: String,
    embedding: [Number], // For storing vector embeddings
    page: Number,
});

const DocumentSchema = new mongoose.Schema({
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    consultantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    filename: { type: String, required: true },
    originalName: { type: String }, // Original filename before multer processing
    path: { type: String, required: true },
    size: { type: Number, required: true },
    status: {
        type: String,
        enum: ['pending', 'vectorized', 'error'],
        default: 'pending',
    },
    errorMessage: { type: String },
    chunks: [ChunkSchema],
    type: {
        type: String,
        enum: ['financial', 'legal', 'policy', 'other'],
        default: 'other',
    },
    creationDate: { type: Date, default: Date.now },
    author: { type: String, default: 'Unknown' },
    author_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    version: { type: Number, required: true, default: 1 },
    documentGroupId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
    tags: { type: [String], default: [] },
}, { timestamps: { createdAt: 'uploadedAt' } });

module.exports = mongoose.model('Document', DocumentSchema);
