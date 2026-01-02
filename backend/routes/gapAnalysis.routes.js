const express = require('express');
const router = express.Router();
const {
  createGapAnalysis,
  getGapAnalysisByCompany,
  getGapAnalysisById,
  updateGapAnalysis,
  approveGapAnalysis,
  deleteGapAnalysis,
  exportGapAnalysisToPdf,
  getLatestGapAnalysisByCompany
} = require('../controllers/gapAnalysis.controller');
const { protect, authorize } = require('../middleware/auth.middleware');

// POST - Crea una nuova GAP Analysis (chiamato da n8n webhook - PUBLIC)
// n8n non ha autenticazione, quindi questo endpoint deve essere pubblico
router.post('/', createGapAnalysis);

// GET - Ottieni latest GAP Analysis by companyId (for n8n - PUBLIC)
router.get('/by-company/:companyId', getLatestGapAnalysisByCompany);

// GET - Ottieni tutte le GAP Analysis per un'azienda (PUBLIC per frontend)
router.get('/', getGapAnalysisByCompany);

// === ROUTES PROTETTI (richiedono autenticazione) ===
// Middleware di protezione per i route seguenti
router.use(protect);

// GET - Ottieni una GAP Analysis specifica
router.get('/:id', authorize('consultant', 'company', 'admin'), getGapAnalysisById);

// PUT - Aggiorna una GAP Analysis (modifiche manuali)
router.put('/:id', authorize('consultant', 'admin'), updateGapAnalysis);

// PUT - Approva una GAP Analysis
router.put('/:id/approve', authorize('company', 'admin'), approveGapAnalysis);

// DELETE - Elimina una GAP Analysis
router.delete('/:id', authorize('consultant', 'admin'), deleteGapAnalysis);

// GET - Esporta come PDF (preparazione dati)
router.get('/:id/export-pdf', authorize('consultant', 'company', 'admin'), exportGapAnalysisToPdf);

module.exports = router;
