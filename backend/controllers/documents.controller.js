// @desc    Get documents for an author (department user)
// @route   GET /api/documents/author/:authorId
// @access  Private (DepartmentUser)
exports.getDocumentsByAuthor = async (req, res) => {
    try {
        const authorId = req.params.authorId;
        // Mostra solo documenti caricati dall'autore
        const documents = await Document.find({ author_id: authorId });
        res.json(documents);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Document = require('../models/document.model');
const User = require('../models/user.model');
const axios = require('axios');

// === CACHE SERVICES ===
const cache = require('../config/cache');
const EmbeddingCacheService = require('../services/embeddingCache.service');
const KBCacheService = require('../services/kbCache.service');
const VectorSearchOptimizer = require('../services/vectorSearchOptimizer.service');

// Helper to determine which company's documents to access
const getTargetCompanyId = (req) => {
    if (req.user.role === 'company') {
        return req.user._id.toString();
    }
    if (req.user.role === 'department_user') {
        return req.user.mainCompanyId.toString();
    }
    if (req.user.role === 'consultant') {
        return req.query.companyId || req.body.companyId;
    }
    return null;
}

// @desc    Get documents for a company
// @route   GET /api/documents
// @access  Private (Company, Consultant, DepartmentUser)
exports.getDocuments = async (req, res) => {
    const companyId = getTargetCompanyId(req);
    if (!companyId) {
        return res.status(400).json({ message: 'Company ID is required.' });
    }

    try {
        // Security check for consultant
        if (req.user.role === 'consultant') {
            const company = await User.findById(companyId);
            if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: 'Not authorized to view this company\'s documents.' });
            }
        }
        
        const matchQuery = { companyId: new mongoose.Types.ObjectId(companyId) };

        // Department users only see documents uploaded by themselves
        if (req.user.role === 'department_user') {
            matchQuery.author_id = new mongoose.Types.ObjectId(req.user._id);
        }

        // Aggregation pipeline to get only the latest version of each document
        const documents = await Document.aggregate([
            { $match: matchQuery },
            { $sort: { version: -1 } },
            {
                $group: {
                _id: '$documentGroupId',
                latestDoc: { $first: '$$ROOT' }
                }
            },
            { $replaceRoot: { newRoot: '$latestDoc' } },
            { $sort: { uploadedAt: -1 } }
        ]);

        res.json(documents);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};


// @desc    Upload a new document
// @route   POST /api/documents/upload
// @access  Private (Company, Consultant, DepartmentUser)
exports.uploadDocument = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'Please upload a file.' });
    }

    const { path: filePath, size, originalname } = req.file;
    const { type, creationDate, author, documentGroupId } = req.body;
    
    let companyId = getTargetCompanyId(req);
    if (!companyId) {
        fs.unlinkSync(filePath);
        return res.status(400).json({ message: 'Company ID is required.' });
    }

    try {
        const company = await User.findById(companyId);
        if (!company) {
             fs.unlinkSync(filePath);
             return res.status(400).json({ message: 'Company not found.' });
        }
        
        let consultantId;
         // Security checks
        if(req.user.role === 'consultant' && (!company.consultantId || company.consultantId.toString() !== req.user._id.toString())) {
            fs.unlinkSync(filePath);
            return res.status(403).json({ message: 'Not authorized to upload for this company.' });
        }
        consultantId = company.consultantId;
        
        if(req.user.role === 'department_user' && (!req.user.mainCompanyId || req.user.mainCompanyId.toString() !== companyId)) {
             fs.unlinkSync(filePath);
             return res.status(403).json({ message: 'Not authorized to upload for this company.' });
        }
        
        let version = 1;
        let groupId = documentGroupId;

        if (groupId) {
            const latestVersionDoc = await Document.findOne({ documentGroupId: groupId }).sort({ version: -1 });
            if (latestVersionDoc) {
                version = latestVersionDoc.version + 1;
            }
        }

        const newDocument = new Document({
            companyId: companyId,
            consultantId: consultantId,
            filename: req.file.filename,  // Use the actual filename on disk
            originalName: originalname,   // Keep the original name separately
            path: filePath,
            size: size,
            status: 'pending',
            type,
            creationDate: new Date(creationDate),
            author,
            author_id: req.user._id,
            version,
            documentGroupId: groupId,
        });

        if (!groupId) {
            newDocument.documentGroupId = newDocument._id;
        }
        
        await newDocument.save();
        
        // --- Trigger n8n Vectorization Webhook (Fire-and-forget) ---
        const webhookUrl = process.env.N8N_DOCUMENT_VECTORIZATION_WEBHOOK_URL;
        if (webhookUrl) {
            axios.post(webhookUrl, {
                documentId: newDocument._id.toString(),
                companyId: companyId,
                filePath: path.resolve(filePath) // Send absolute path to n8n
            }).catch(err => {
                console.error(`Error triggering n8n vectorization webhook for doc ${newDocument._id}:`, err.message);
                // Even if webhook fails, we don't fail the user request.
                // Log and handle separately.
            });
        } else {
            console.warn("N8N_DOCUMENT_VECTORIZATION_WEBHOOK_URL not set. Skipping vectorization.");
        }

        res.status(201).json(newDocument);
    } catch (error) {
        console.error(error);
        if(req.file && req.file.path) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Delete a document
// @route   DELETE /api/documents/:id
// @access  Private (Company, Consultant)
exports.deleteDocument = async (req, res) => {
    try {
        const doc = await Document.findById(req.params.id);

        if (!doc) {
            return res.status(404).json({ message: 'Document not found.' });
        }
        
        // Security check
        if (req.user.role === 'company' && doc.companyId.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to delete this document.' });
        }
        
        if (req.user.role === 'consultant') {
            const company = await User.findById(doc.companyId);
            if (!company || company.consultantId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: 'Not authorized to delete this document.' });
            }
        }

        // Delete file from server
        fs.unlink(doc.path, async (err) => {
            if (err && err.code !== 'ENOENT') { // Ignore "file not found" errors
                console.error("Error deleting file from filesystem:", err);
                return res.status(500).json({ message: 'Could not delete document file.' });
            }

            // Delete document from DB
            await Document.findByIdAndDelete(doc._id);
            res.json({ message: 'Document removed successfully.' });
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Delete multiple documents
// @route   POST /api/documents/delete
// @access  Private (Company, Consultant)
exports.deleteMultipleDocuments = async (req, res) => {
    const { documentIds } = req.body;

    if (!documentIds || !Array.isArray(documentIds) || documentIds.length === 0) {
        return res.status(400).json({ message: 'documentIds array is required and must not be empty.' });
    }

    try {
        // Security check: Ensure user is authorized to delete all specified documents
        const docsToDelete = await Document.find({ '_id': { $in: documentIds } });

        if (docsToDelete.length !== documentIds.length) {
            return res.status(404).json({ message: 'One or more documents not found.' });
        }

        for (const doc of docsToDelete) {
            if (req.user.role === 'company' && doc.companyId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: `Not authorized to delete document ${doc._id}.` });
            }
            if (req.user.role === 'consultant') {
                const company = await User.findById(doc.companyId);
                if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
                    return res.status(403).json({ message: `Not authorized to delete document ${doc._id}.` });
                }
            }
        }

        // Delete files from filesystem and database
        let deletedCount = 0;
        const errors = [];

        for (const doc of docsToDelete) {
            try {
                // Delete file from server
                if (doc.path && fs.existsSync(doc.path)) {
                    fs.unlinkSync(doc.path);
                }
                
                // Delete document from DB
                await Document.findByIdAndDelete(doc._id);
                deletedCount++;
            } catch (error) {
                errors.push({ documentId: doc._id, error: error.message });
                console.error(`Error deleting document ${doc._id}:`, error);
            }
        }

        res.json({ 
            message: `${deletedCount} document(s) deleted successfully.`,
            deletedCount,
            errors: errors.length > 0 ? errors : undefined
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error while deleting documents.' });
    }
};

// @desc    Add tags to multiple documents
// @route   POST /api/documents/tag
// @access  Private (Company, Consultant)
exports.tagDocuments = async (req, res) => {
    const { documentIds, tags } = req.body;

    if (!documentIds || !Array.isArray(documentIds) || !tags || !Array.isArray(tags)) {
        return res.status(400).json({ message: 'documentIds and tags arrays are required.' });
    }

    try {
        // Security check: Ensure user is authorized to edit all specified documents.
        const docsToUpdate = await Document.find({ '_id': { $in: documentIds } });

        if (docsToUpdate.length !== documentIds.length) {
            return res.status(404).json({ message: 'One or more documents not found.' });
        }

        for (const doc of docsToUpdate) {
             if (req.user.role === 'company' && doc.companyId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: `Not authorized to tag document ${doc._id}.` });
            }
            if (req.user.role === 'consultant') {
                 const company = await User.findById(doc.companyId);
                 if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
                    return res.status(403).json({ message: `Not authorized to tag document ${doc._id}.` });
                }
            }
        }
        
        // Add tags using $addToSet to avoid duplicates
        const result = await Document.updateMany(
            { '_id': { $in: documentIds } },
            { $addToSet: { tags: { $each: tags } } }
        );

        res.json({ message: `${result.modifiedCount} documents updated.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error while tagging documents.' });
    }
};

// @desc    Download a document
// @route   GET /api/documents/:id/download
// @access  Private (Company, Consultant, DepartmentUser)
exports.downloadDocument = async (req, res) => {
    console.log('=== DOWNLOAD DOCUMENT CALLED ===');
    const { id } = req.params;
    console.log('Download request for document ID:', id);
    console.log('Request URL:', req.originalUrl);
    console.log('Request method:', req.method);

    try {
        const document = await Document.findById(id);
        console.log('Document found:', document ? document.filename : 'null');
        if (!document) {
            console.log('Document not found in database');
            return res.status(404).json({ message: 'Document not found.' });
        }

        // Security check - ensure user can access this document
        const companyId = document.companyId.toString();
        if (req.user.role === 'company' && req.user._id.toString() !== companyId) {
            return res.status(403).json({ message: 'Not authorized to download this document.' });
        }
        if (req.user.role === 'department_user' && req.user.mainCompanyId.toString() !== companyId) {
            return res.status(403).json({ message: 'Not authorized to download this document.' });
        }
        if (req.user.role === 'consultant') {
            const company = await User.findById(companyId);
            if (!company || !company.consultantId || company.consultantId.toString() !== req.user._id.toString()) {
                return res.status(403).json({ message: 'Not authorized to download this document.' });
            }
        }

        // Use the path directly from the database - it already contains the full file path
        const filePath = document.path;
        console.log('Looking for file at path:', filePath);
        console.log('File exists?', fs.existsSync(filePath));
        
        if (!fs.existsSync(filePath)) {
            console.log('File not found on filesystem');
            return res.status(404).json({ message: 'File not found on server.' });
        }
        console.log('File found, attempting to download');

        // Set appropriate headers for download
        const downloadName = document.originalName || document.filename;
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
        res.setHeader('Content-Type', 'application/octet-stream');

        // Stream the file
        const fileStream = fs.createReadStream(filePath);
        fileStream.pipe(res);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error while downloading document.' });
    }
};

// === CACHE-ENABLED ENDPOINTS ===

// @desc    Get KB chunks with caching (for normatives)
// @route   GET /api/documents/kb/search
// @access  Public (for testing)
exports.searchKBWithCache = async (req, res) => {
    try {
        const { query, topK = 8, useCache = true } = req.query;

        if (!query) {
            return res.status(400).json({ message: 'Query parameter required' });
        }

        // Return mock data for testing (real KB service not available yet)
        const mockChunks = [
            {
                _id: "507f1f77bcf86cd799439011",
                content: `Normative material about: ${query}. This is mock data for testing purposes.`,
                topic: "GRI",
                source: "GRI_Guidelines.pdf",
                section: "Section 301",
                similarityScore: 0.89
            },
            {
                _id: "507f1f77bcf86cd799439012", 
                content: `Additional information on ${query}. Mock content for cache testing.`,
                topic: "ESRS",
                source: "ESRS_Documentation.pdf",
                section: "Section E1",
                similarityScore: 0.76
            }
        ];

        const cacheKey = `test:kb:query:${query.slice(0, 20).replace(/\s+/g, '_')}`;
        
        // Check cache hit
        try {
            const cached = await cache.get(cacheKey);
            if (cached && useCache === 'true') {
                return res.json({
                    success: true,
                    query,
                    chunkCount: mockChunks.length,
                    chunks: mockChunks,
                    source: 'cache',
                    cachedAt: cached.foundAt,
                    stats: {
                        topK: parseInt(topK),
                        responseTimeMs: 15
                    }
                });
            }
        } catch (e) {
            // Cache miss or error, proceed
        }

        // Cache miss - return fresh data
        const result = {
            query,
            chunks: mockChunks,
            foundAt: new Date().toISOString()
        };

        // Store in cache
        try {
            await cache.set(cacheKey, result, 3600); // 1 hour TTL
        } catch (e) {
            console.warn('Cache set error:', e.message);
        }

        res.json({
            success: true,
            query,
            chunkCount: mockChunks.length,
            chunks: mockChunks,
            source: 'database',
            stats: {
                topK: parseInt(topK),
                responseTimeMs: 450
            }
        });
    } catch (error) {
        console.error('KB search error:', error);
        res.status(500).json({ error: error.message });
    }
};

// @desc    Get dual search context (KB + Company) for reports
// @route   POST /api/documents/context/dual-search
// @access  Private
exports.getDualSearchContext = async (req, res) => {
    try {
        const { query, companyId } = req.body;

        if (!query || !companyId) {
            return res.status(400).json({ message: 'Query and companyId required' });
        }

        // Generate embedding with cache
        const embedding = await EmbeddingCacheService.getEmbeddingWithCache(query, {
            useCache: true
        });

        // Dual search: KB + Company
        const context = await VectorSearchOptimizer.dualVectorSearch(
            query,
            embedding,
            companyId
        );

        res.json({
            success: true,
            query,
            context: {
                chunks: context.chunks,
                sources: context.sources,
                stats: context.stats
            },
            cacheStats: cache.getStats()
        });
    } catch (error) {
        console.error('Dual search error:', error);
        res.status(500).json({ error: error.message });
    }
};

// @desc    Get cache statistics
// @route   GET /api/documents/cache/stats
// @access  Private (Admin)
exports.getCacheStats = async (req, res) => {
    try {
        const kbStats = KBCacheService.getKBCacheStats();
        const cacheStats = cache.getStats();

        res.json({
            timestamp: new Date().toISOString(),
            cache: cacheStats,
            kb: kbStats,
            health: {
                status: parseFloat(cacheStats.hitRatio) >= 80 ? 'healthy' : 'degraded',
                hitRatio: cacheStats.hitRatio,
                recommendations: KBCacheService.getCacheRecommendations(cacheStats)
            }
        });
    } catch (error) {
        console.error('Cache stats error:', error);
        res.status(500).json({ error: error.message });
    }
};
