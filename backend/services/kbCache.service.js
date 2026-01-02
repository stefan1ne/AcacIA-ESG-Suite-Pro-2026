/**
 * KB Vector Cache Service
 * 
 * Gestisce caching intelligente per normative e templates
 * Ottimizza recupero vettori da MongoDB Vector Search
 */

const cache = require('../config/cache');
const Document = require('../models/document.model');
const crypto = require('crypto');

class KBCacheService {
  /**
   * Genera hash della query per tracking
   */
  static generateQueryHash(query, topK = 8) {
    return crypto.createHash('md5').update(`${query}-${topK}`).digest('hex');
  }

  /**
   * Recupera KB chunks con caching intelligente
   * 
   * Strategia:
   * 1. Controlla cache Redis/Memory per query identica
   * 2. Se non trovato, esegui vector search MongoDB
   * 3. Cachea il risultato
   * 4. Ritorna chunks ordinati per rilevanza
   */
  static async getKBChunksWithCache(query, options = {}) {
    const {
      topK = 8,
      topic = null, // 'GRI', 'ESRS', 'SDG', null per tutti
      useCache = true
    } = options;

    try {
      const queryHash = this.generateQueryHash(query, topK);
      
      // Verifica che cache sia disponibile
      if (!cache || !cache.keys || !cache.keys.kbQuery) {
        console.warn('⚠️ Cache system not ready, executing without cache');
        return await this.vectorSearchKB(query, { topK, topic });
      }
      
      const cacheKey = cache.keys.kbQuery(queryHash);

      // 1. Prova cache
      if (useCache) {
        const cached = await cache.get(cacheKey);
        if (cached) {
          console.log(`✅ KB Query cached (${cached.chunks.length} chunks)`);
          return cached;
        }
      }

      // 2. Esegui vector search
      console.log(`🔍 Vector search for KB: "${query.slice(0, 50)}..."`);
      const chunks = await this.vectorSearchKB(query, topK, topic);

      // 3. Cachea il risultato (TTL: 1 ora per query dinamiche)
      const result = {
        query,
        topic,
        chunks,
        foundAt: new Date().toISOString(),
        chunkCount: chunks.length
      };

      await cache.set(cacheKey, result, cache.ttl.embeddings);

      return result;
    } catch (error) {
      console.error('KB Cache Service error:', error);
      throw error;
    }
  }

  /**
   * Vector search su MongoDB collection kb_vectors
   */
  static async vectorSearchKB(query, topK = 8, topic = null) {
    try {
      // Try to load KBVector model, fallback to Document model
      let KBVector;
      try {
        KBVector = require('../models/kbVector.model');
      } catch (e) {
        // Fallback to document model if kbVector doesn't exist
        KBVector = require('../models/document.model');
      }

      // Genera embedding della query tramite OpenAI
      const { generateEmbedding } = require('./embedding.service');
      const queryEmbedding = await generateEmbedding(query);

      // Build pipeline
      const pipeline = [
        {
          $search: {
            cosmosSearch: true,
            vector: queryEmbedding,
            k: topK,
            ...(topic && { filter: { 'topic': topic } })
          }
        },
        {
          $project: {
            similarityScore: { $meta: 'searchScore' },
            content: 1,
            topic: 1,
            source: 1,
            section: 1,
            _id: 1
          }
        },
        {
          $sort: { similarityScore: -1 }
        },
        {
          $limit: topK
        }
      ];

      const chunks = await KBVector.aggregate(pipeline);
      return chunks;
    } catch (error) {
      console.error('Vector search KB error:', error);
      throw error;
    }
  }

  /**
   * Pre-cachea normative comuni al startup
   * Riduce cold-start latency
   */
  static async prewarmKBCache() {
    try {
      console.log('🔥 Pre-warming KB cache...');

      // Verifica che cache sia disponibile
      if (!cache || !cache.keys) {
        console.warn('⚠️ Cache not ready for prewarm, skipping');
        return;
      }

      const commonQueries = [
        // GRI Standards
        'GRI 301 Materials - standard di rendicontazione',
        'GRI 302 Energy consumption and emissions',
        'GRI 305 Emissioni di gas serra',
        'GRI 306 Gestione rifiuti',
        
        // ESRS
        'ESRS E1 Cambiamento climatico',
        'ESRS E2 Inquinamento atmosferico',
        'ESRS S1 Forza lavoro',
        'ESRS S2 Lavoratori della catena del valore',
        
        // SDGs
        'SDG 5 Gender equality',
        'SDG 7 Affordable and clean energy',
        'SDG 13 Climate action',
        
        // Common templates
        'Template bilancio di sostenibilità italiano',
        'Template impact report structure',
        'KPI reporting framework'
      ];

      let prewarmed = 0;
      for (const query of commonQueries) {
        try {
          await this.getKBChunksWithCache(query, { useCache: false }); // Force retrieve
          prewarmed++;
          await new Promise(r => setTimeout(r, 500)); // Rate limit
        } catch (error) {
          console.warn(`⚠️ Prewarm failed for: ${query}`, error.message);
        }
      }

      console.log(`✅ Pre-warmed ${prewarmed}/${commonQueries.length} queries`);
    } catch (error) {
      console.error('Prewarm error:', error);
    }
  }

  /**
   * Invalida cache quando KB viene aggiornato
   */
  static async invalidateKBCache(topic = null) {
    try {
      if (topic) {
        const cacheKey = cache.keys.kbChunks(topic);
        await cache.delete(cacheKey);
        console.log(`🧹 Invalidated KB cache for topic: ${topic}`);
      } else {
        // Invalida tutti i template caches
        console.log('🧹 Full KB cache invalidation not fully implemented');
        // In produzione, usare Redis PATTERN matching
      }
    } catch (error) {
      console.error('KB cache invalidation error:', error);
    }
  }

  /**
   * Getter: statistiche utilizzo cache KB
   */
  static getKBCacheStats() {
    const stats = cache.getStats();
    return {
      ...stats,
      service: 'KB Cache',
      recommendations: this.getCacheRecommendations(stats)
    };
  }

  /**
   * Raccomandazioni basate su metriche
   */
  static getCacheRecommendations(stats) {
    const recommendations = [];

    if (stats.hitRatio < 50) {
      recommendations.push('⚠️ Hit ratio basso (<50%). Aumentare TTL o pre-warming.');
    }
    if (stats.hits === 0) {
      recommendations.push('⚠️ Nessun cache hit. Verificare strategie di query.');
    }
    if (stats.inMemorySize > 400) {
      recommendations.push('⚠️ In-memory cache quasi pieno. Redis server potrebbe essere offline.');
    }

    return recommendations;
  }
}

module.exports = KBCacheService;
