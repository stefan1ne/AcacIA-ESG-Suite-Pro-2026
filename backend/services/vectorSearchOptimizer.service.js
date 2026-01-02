/**
 * MongoDB Vector Search Optimization Service
 * 
 * Ottimizza query vector search per performance:
 * - Limiting intelligente (non sempre 20 chunks)
 * - Relevance scoring
 * - Filtering per topic/source
 * - Pipeline aggregation ottimizzate
 */

const Document = require('../models/document.model');

class VectorSearchOptimizer {
  /**
   * Configura limiti intelligenti basati su tipo di query
   */
  static getOptimalTopK(queryType, companyId = null) {
    const config = {
      // Query normative (GRI, ESRS, SDG) → Recupera meno chunks, sono standard
      'normative_query': { topK: 6, topic: 'normative', source: 'kb_vectors' },
      
      // Query company-specific data → Più chunks, sono specifici
      'company_data': { topK: 15, topic: null, source: 'document_vectors' },
      
      // Report generation → Balanced mix
      'report_generation': { topK: 8, topic: null, source: 'kb_vectors' }, // Plus 15 da company
      
      // Action plan generation → Focus su gap
      'action_plan': { topK: 10, topic: null, source: 'document_vectors' },
      
      // Default
      'default': { topK: 8, topic: null, source: null }
    };

    return config[queryType] || config['default'];
  }

  /**
   * Vector search ottimizzato con relevance scoring
   */
  static async optimizedVectorSearch(query, embedding, options = {}) {
    const {
      queryType = 'default',
      companyId = null,
      source = 'kb_vectors', // 'kb_vectors' o 'document_vectors'
      topic = null,
      minRelevance = 0.5 // Score minimo (0-1)
    } = options;

    try {
      const config = this.getOptimalTopK(queryType, companyId);
      const topK = options.topK || config.topK;

      console.log(`🔍 Optimized search: ${queryType} | topK=${topK} | minRelevance=${minRelevance}`);

      // Selectiona collection
      const VectorModel = source === 'kb_vectors' 
        ? require('../models/kbVector.model')
        : require('../models/documentVector.model');

      // Build aggregation pipeline
      const pipeline = [
        // 1. Vector search
        {
          $search: {
            cosmosSearch: true,
            vector: embedding,
            k: topK * 2, // Recupera 2x per filtrare
            ...(topic && { filter: { 'topic': topic } }),
            ...(companyId && source === 'document_vectors' && { 
              filter: { 'companyId': companyId } 
            })
          }
        },

        // 2. Project similarity score
        {
          $project: {
            similarityScore: { $meta: 'searchScore' },
            content: 1,
            topic: 1,
            source: 1,
            section: 1,
            metadata: 1,
            _id: 1
          }
        },

        // 3. Filtra per relevance minima
        {
          $match: {
            similarityScore: { $gte: minRelevance }
          }
        },

        // 4. Normalizza score e aggiungi boost per tipo
        {
          $addFields: {
            adjustedScore: {
              $multiply: [
                '$similarityScore',
                { $cond: [{ $eq: ['$topic', topic] }, 1.2, 1.0] } // Boost match topic
              ]
            }
          }
        },

        // 5. Sort per adjusted score
        {
          $sort: { adjustedScore: -1 }
        },

        // 6. Limit a topK
        {
          $limit: topK
        },

        // 7. Project finale (rimuovi campi intermedi)
        {
          $project: {
            similarityScore: 1,
            adjustedScore: 1,
            content: 1,
            topic: 1,
            source: 1,
            section: 1,
            metadata: 1,
            _id: 1,
            rank: { $meta: 'searchSequenceToken' }
          }
        }
      ];

      const results = await VectorModel.aggregate(pipeline);

      // Aggiungi metadata di ottimizzazione
      return {
        chunks: results,
        stats: {
          count: results.length,
          avgScore: results.reduce((sum, r) => sum + r.similarityScore, 0) / (results.length || 1),
          topScore: results[0]?.similarityScore,
          queryType,
          source,
          topK
        }
      };
    } catch (error) {
      console.error('Optimized vector search error:', error);
      throw error;
    }
  }

  /**
   * Dual vector search: KB + Company data con intelligente merging
   */
  static async dualVectorSearch(query, embedding, companyId, options = {}) {
    try {
      console.log(`🔄 Dual search: ${query.slice(0, 40)}... for company ${companyId}`);

      // Parallelize search
      const [kbResults, companyResults] = await Promise.all([
        // Search in KB (normatives/templates)
        this.optimizedVectorSearch(query, embedding, {
          queryType: 'normative_query',
          source: 'kb_vectors',
          minRelevance: 0.6
        }),

        // Search in company data
        this.optimizedVectorSearch(query, embedding, {
          queryType: 'company_data',
          companyId,
          source: 'document_vectors',
          minRelevance: 0.5
        })
      ]);

      // Merge results: prioritizza company data, poi KB
      const merged = [
        ...companyResults.chunks.map(c => ({ ...c, source: 'company' })),
        ...kbResults.chunks.map(c => ({ ...c, source: 'normative' }))
      ];

      return {
        chunks: merged.slice(0, 25), // Total max 25 chunks
        sources: {
          company: companyResults.chunks.length,
          normative: kbResults.chunks.length
        },
        stats: {
          totalChunks: merged.length,
          avgRelevance: (kbResults.stats.avgScore + companyResults.stats.avgScore) / 2
        }
      };
    } catch (error) {
      console.error('Dual vector search error:', error);
      throw error;
    }
  }

  /**
   * Filtering intelligente per ridurre chunks
   */
  static filterByRelevanceAndDiversity(chunks, options = {}) {
    const {
      maxChunks = 8,
      diversityThreshold = 0.7, // Diversificare topic
      minScore = 0.5
    } = options;

    try {
      // 1. Filtra per score minimo
      let filtered = chunks.filter(c => c.similarityScore >= minScore);

      // 2. Diversifica: non recuperare 3 chunks dello stesso paragrafo
      const selected = [];
      const sourceCount = {};

      for (const chunk of filtered) {
        const key = `${chunk.source}:${chunk.section}`;
        sourceCount[key] = (sourceCount[key] || 0) + 1;

        if (sourceCount[key] <= 2) { // Max 2 per source/section
          selected.push(chunk);
          if (selected.length >= maxChunks) break;
        }
      }

      console.log(`📊 Filtered: ${chunks.length} → ${selected.length} (diversity applied)`);
      return selected;
    } catch (error) {
      console.error('Filtering error:', error);
      return chunks.slice(0, maxChunks);
    }
  }

  /**
   * Indici MongoDB consigliati per performance
   * Esegui una volta durante setup
   */
  static async createOptimalIndexes() {
    try {
      console.log('📑 Creating optimal indexes for vector search...');

      // Try to load models, skip if not available
      let KBVector, DocumentVector;
      try {
        KBVector = require('../models/kbVector.model');
      } catch (e) {
        console.warn('⚠️ kbVector.model not available, skipping KB index creation');
      }
      
      try {
        DocumentVector = require('../models/documentVector.model');
      } catch (e) {
        console.warn('⚠️ documentVector.model not available, skipping DocumentVector index creation');
      }

      // KB Vectors indexes
      if (KBVector) {
        await KBVector.collection.createIndex({ 'topic': 1, 'source': 1 });
        await KBVector.collection.createIndex({ 'createdAt': -1 });
      }

      // Document Vectors indexes
      if (DocumentVector) {
        await DocumentVector.collection.createIndex({ 'companyId': 1, 'createdAt': -1 });
        await DocumentVector.collection.createIndex({ 'topic': 1, 'companyId': 1 });
      }

      console.log('✅ Indexes created successfully');
    } catch (error) {
      console.error('Index creation error:', error);
    }
  }

  /**
   * Query complexity analyzer
   * Valuta se una query è complex
   */
  static analyzeQueryComplexity(query) {
    const wordCount = query.split(/\s+/).length;
    const isComplex = wordCount > 10 || query.includes('AND') || query.includes('OR');
    
    return {
      wordCount,
      isComplex,
      suggestedTopK: isComplex ? 12 : 8
    };
  }

  /**
   * Recommendations per ottimizzazione
   */
  static getOptimizationRecommendations() {
    return {
      indexes: {
        status: '✅ Create indexes on topic, companyId, source',
        command: `
          db.kb_vectors.createIndex({topic: 1, source: 1});
          db.document_vectors.createIndex({companyId: 1, createdAt: -1});
        `
      },
      topK: {
        normative: '6-8 chunks (standard, searchable)',
        company: '12-15 chunks (specific, varied)',
        report: '8 normative + 15 company = 23 total'
      },
      caching: {
        normative: 'TTL: 24h (cambiano raramente)',
        company: 'TTL: 1h (cambiano moderatamente)',
        embeddings: 'TTL: 1h (riutilizzo query simili)'
      }
    };
  }
}

module.exports = VectorSearchOptimizer;
