const express = require('express');
const router = express.Router();
const kbController = require('../controllers/kb.controller');

/**
 * POST /api/kb/update
 * Aggiorna la Knowledge Base evitando duplicazioni
 * 
 * Body:
 * {
 *   "documents": [
 *     {
 *       "externalId": "pdf-policy-2025",
 *       "text": "Contenuto del documento...",
 *       "metadata": { "source": "pdf", "category": "governance" },
 *       "keywords": ["governance", "esg"],
 *       "quality_score": 0.9
 *     }
 *   ]
 * }
 */
router.post('/update', kbController.updateKB);

/**
 * GET /api/kb/docs-needing-vectorization
 * Ottieni documenti che necessitano di vettorializzazione
 * 
 * Query params:
 * - limit: numero di documenti da ritornare (default: 50)
 */
router.get('/docs-needing-vectorization', kbController.getDocsNeedingVectorization);

/**
 * POST /api/kb/save-embeddings
 * Salva gli embeddings generati da n8n
 * 
 * Body:
 * {
 *   "batchIndex": 0,
 *   "docCount": 10,
 *   "docIds": ["id1", "id2", ...],
 *   "embeddings": [
 *     {
 *       "docId": "id1",
 *       "vector": [0.1, 0.2, 0.3, ...]
 *     }
 *   ]
 * }
 */
router.post('/save-embeddings', kbController.saveEmbeddings);

/**
 * GET /api/kb/stats
 * Ottieni statistiche della Knowledge Base
 */
router.get('/stats', kbController.getKBStats);

/**
 * POST /api/kb/search-by-vector
 * Cerca documenti per similarità vettoriale (RAG)
 * 
 * Body:
 * {
 *   "vector": [0.1, 0.2, 0.3, ...],
 *   "limit": 5,
 *   "complianceType": "esrs_mandatory"
 * }
 */
router.post('/search-by-vector', kbController.searchByVector);

module.exports = router;
