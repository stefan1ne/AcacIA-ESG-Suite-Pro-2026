const KBVector = require('../models/kbVector.model');

/**
 * Aggiorna la Knowledge Base evitando duplicazioni
 * 
 * Logica:
 * 1. Per ogni documento ricevuto
 * 2. Cerca se esiste un documento con lo stesso externalId
 * 3. Se esiste e il contenuto è uguale → SKIP (nessuna modifica)
 * 4. Se esiste e il contenuto è diverso → UPDATE (segna per ri-vettorializzazione)
 * 5. Se non esiste → INSERT (nuovo documento)
 */
exports.updateKB = async (req, res) => {
  try {
    const { documents } = req.body;

    console.log('📥 KB Update request received');
    console.log('   - Documents count:', documents?.length);

    // Validazione input
    if (!Array.isArray(documents) || documents.length === 0) {
      return res.status(400).json({ 
        error: 'Invalid input: documents must be a non-empty array' 
      });
    }

    const results = {
      inserted: [],
      updated: [],
      skipped: [],
      errors: []
    };

    // Processa ogni documento
    for (const doc of documents) {
      try {
        // Validazione documento
        if (!doc.externalId) {
          results.errors.push({
            doc: doc.title || 'Unknown',
            reason: 'Missing externalId'
          });
          continue;
        }

        if (!doc.text || !doc.text.trim()) {
          results.errors.push({
            doc: doc.title || doc.externalId,
            reason: 'Missing or empty text'
          });
          continue;
        }

        // Ricerca documento esistente
        const existing = await KBVector.findOne({ externalId: doc.externalId });

        if (existing) {
          // CASO 1: Documento esiste
          console.log(`🔍 Found existing document: ${doc.externalId}`);

          // Confronta il contenuto
          const contentChanged = existing.text !== doc.text;
          const metadataChanged = JSON.stringify(existing.metadata) !== JSON.stringify(doc.metadata || {});

          if (!contentChanged && !metadataChanged) {
            // Nessuna modifica
            console.log(`   → No changes, skipping`);
            results.skipped.push({
              externalId: doc.externalId,
              title: doc.title,
              reason: 'Content unchanged'
            });
          } else {
            // Contenuto cambiato → Aggiorna
            console.log(`   → Content changed, updating...`);
            
            existing.text = doc.text;
            existing.metadata = doc.metadata || existing.metadata;
            existing.keywords = doc.keywords || existing.keywords;
            existing.needsReVectorization = true; // FLAG: Richiede ri-vettorializzazione
            existing.updated_by = doc.updated_by || 'kb-update-api';

            await existing.save();

            results.updated.push({
              externalId: doc.externalId,
              title: doc.title,
              message: 'Updated and marked for re-vectorization'
            });
          }
        } else {
          // CASO 2: Documento nuovo
          console.log(`✨ Creating new document: ${doc.externalId}`);

          const newDoc = new KBVector({
            externalId: doc.externalId,
            text: doc.text,
            embedding: doc.embedding || [], // Inizialmente vuoto, sarà riempito da n8n
            metadata: doc.metadata || {},
            keywords: doc.keywords || [],
            needsReVectorization: !doc.embedding, // TRUE se non ha embedding
            created_by: doc.created_by || 'kb-update-api',
            quality_score: doc.quality_score || 0.8,
            is_indexed_for_search: doc.is_indexed_for_search !== false
          });

          await newDoc.save();

          results.inserted.push({
            externalId: doc.externalId,
            title: doc.title,
            message: 'Created and marked for vectorization'
          });
        }
      } catch (docError) {
        console.error(`❌ Error processing document ${doc.externalId}:`, docError.message);
        results.errors.push({
          doc: doc.title || doc.externalId,
          reason: docError.message
        });
      }
    }

    console.log('✅ KB Update completed');
    console.log(`   - Inserted: ${results.inserted.length}`);
    console.log(`   - Updated: ${results.updated.length}`);
    console.log(`   - Skipped: ${results.skipped.length}`);
    console.log(`   - Errors: ${results.errors.length}`);

    res.json({
      success: true,
      message: 'KB update completed',
      stats: {
        total: documents.length,
        inserted: results.inserted.length,
        updated: results.updated.length,
        skipped: results.skipped.length,
        errors: results.errors.length
      },
      details: results
    });
  } catch (error) {
    console.error('❌ Error in KB update:', error);
    res.status(500).json({ 
      error: error.message,
      details: error.stack 
    });
  }
};

/**
 * Ottieni documenti che necessitano di ri-vettorializzazione
 */
exports.getDocsNeedingVectorization = async (req, res) => {
  try {
    const { limit = 50 } = req.query;

    console.log('🔍 Fetching documents needing vectorization');

    const docs = await KBVector.find({ needsReVectorization: true })
      .limit(parseInt(limit))
      .select('_id externalId text metadata')
      .lean();

    console.log(`   - Found ${docs.length} documents`);

    res.json({
      success: true,
      count: docs.length,
      documents: docs
    });
  } catch (error) {
    console.error('Error fetching docs for vectorization:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Salva gli embeddings generati da n8n
 */
exports.saveEmbeddings = async (req, res) => {
  try {
    const { batchIndex, docCount, docIds, embeddings } = req.body;

    console.log('💾 Saving embeddings');
    console.log(`   - Batch: ${batchIndex}`);
    console.log(`   - Docs: ${docCount}`);

    if (!Array.isArray(embeddings) || embeddings.length === 0) {
      return res.status(400).json({ error: 'No embeddings provided' });
    }

    let updatedCount = 0;
    const errors = [];

    // Salva ogni embedding
    for (const embData of embeddings) {
      try {
        const { docId, vector } = embData;

        if (!vector || !Array.isArray(vector)) {
          errors.push(`Invalid vector for doc ${docId}`);
          continue;
        }

        await KBVector.updateOne(
          { _id: docId },
          {
            embedding: vector,
            needsReVectorization: false, // Marca come vettorializzato
            'metadata.vectorized_at': new Date()
          }
        );

        updatedCount++;
      } catch (err) {
        errors.push(`Error saving embedding for ${embData.docId}: ${err.message}`);
      }
    }

    console.log(`✅ Embeddings saved: ${updatedCount}/${embeddings.length}`);

    res.json({
      success: true,
      message: 'Embeddings saved successfully',
      stats: {
        updated: updatedCount,
        failed: errors.length
      },
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    console.error('Error saving embeddings:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Ottieni statistiche della Knowledge Base
 */
exports.getKBStats = async (req, res) => {
  try {
    const total = await KBVector.countDocuments();
    const withEmbeddings = await KBVector.countDocuments({ embedding: { $ne: [] } });
    const needsVectorization = await KBVector.countDocuments({ needsReVectorization: true });
    const categories = await KBVector.distinct('metadata.source_category');
    const languages = await KBVector.distinct('metadata.language');

    res.json({
      success: true,
      stats: {
        total,
        withEmbeddings,
        needsVectorization,
        categories,
        languages
      }
    });
  } catch (error) {
    console.error('Error getting KB stats:', error);
    res.status(500).json({ error: error.message });
  }
};

/**
 * Cerca documenti per similarità vettoriale (RAG)
 */
exports.searchByVector = async (req, res) => {
  try {
    const { vector, limit = 5, complianceType } = req.body;

    if (!Array.isArray(vector) || vector.length === 0) {
      return res.status(400).json({ error: 'Invalid vector' });
    }

    console.log(`🔍 Vector search: limit=${limit}, complianceType=${complianceType}`);

    // Query per ricerca di similarità
    let query = {
      embedding: { $exists: true, $ne: [] },
      is_indexed_for_search: true
    };

    if (complianceType) {
      query['metadata.applies_to'] = complianceType;
    }

    // Nota: MongoDB Atlas Search può fare vector search, 
    // ma per ora facciamo ricerca semplice per topic/categoria
    const results = await KBVector.find(query)
      .limit(parseInt(limit))
      .select('externalId text metadata')
      .lean();

    res.json({
      success: true,
      results
    });
  } catch (error) {
    console.error('Error in vector search:', error);
    res.status(500).json({ error: error.message });
  }
};
