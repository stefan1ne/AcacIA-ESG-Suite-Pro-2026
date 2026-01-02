
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDocuments, uploadDocument, deleteDocument, deleteMultipleDocuments, tagDocuments, downloadDocument, searchKBWithCache, getDualSearchContext, getCacheStats } = require('../controllers/documents.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// Multer config for file storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // This logic relies on the `protect` middleware running first to attach `req.user`
    const getCompanyId = () => {
        if (req.user.role === 'company') return req.user.id;
        if (req.user.role === 'department_user') return req.user.mainCompanyId.toString();
        // For consultants, the companyId must be sent in the multipart form body
        if (req.user.role === 'consultant') return req.body.companyId;
        return null;
    }

    const companyId = getCompanyId();

    if (!companyId) {
        // This will stop the upload and pass an error to the controller
        return cb(new Error('Could not determine company for storage destination.'), '');
    }

    const uploadBaseDir = process.env.UPLOAD_BASE_DIR || 'uploads';
    const companyDir = path.join(uploadBaseDir, companyId);
    
    // Create the company-specific directory if it doesn't exist
    fs.mkdirSync(companyDir, { recursive: true });
    
    cb(null, companyDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

// All routes are protected
router.use(protect);

// Documenti caricati da un autore (department user)
router.get('/author/:authorId', authorize('admin', 'company', 'department_user'), require('../controllers/documents.controller').getDocumentsByAuthor);

// Debug middleware
router.use((req, res, next) => {
    console.log('Documents route called:', req.method, req.originalUrl);
    next();
});

// Note: The `protect` middleware MUST run before `upload.single` for `req.user` to be available
router.route('/')
  .get(authorize('company', 'consultant', 'department_user'), getDocuments);

router.route('/upload')
  .post(authorize('company', 'consultant', 'department_user'), upload.single('document'), uploadDocument);

router.route('/tag')
  .post(authorize('company', 'consultant'), tagDocuments);

router.route('/tags')
  .post(authorize('company', 'consultant'), tagDocuments);

router.route('/delete')
  .post(authorize('company', 'consultant'), deleteMultipleDocuments);

// Specific routes first
router.get('/:id/download', authorize('company', 'consultant', 'department_user'), downloadDocument);

// === CACHE ENDPOINTS === (public for testing)
router.get('/kb/search', searchKBWithCache);
router.post('/context/dual-search', getDualSearchContext);
router.get('/cache/stats', getCacheStats);

router.route('/:id')
  .delete(authorize('company', 'consultant'), deleteDocument);

module.exports = router;