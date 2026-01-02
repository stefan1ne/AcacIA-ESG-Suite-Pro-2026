/**
 * Embedding Cache Service
 * 
 * Evita di ricalcolare embeddings per testi identici
 * Riduce costi OpenAI e latenza
 */

const cache = require('../config/cache');
const crypto = require('crypto');

class EmbeddingCacheService {
  /**
   * Genera hash del testo per cache lookup
   */
  static generateTextHash(text) {
    return crypto.createHash('sha256').update(text).digest('hex');
  }

  /**
   * Recupera embedding con caching
   */
  static async getEmbeddingWithCache(text, options = {}) {
    const {
      useCache = true,
      model = 'text-embedding-3-small'
    } = options;

    try {
      const textHash = this.generateTextHash(text);
      const cacheKey = cache.keys.embedding(text);

      // 1. Prova cache
      if (useCache) {
        const cached = await cache.get(cacheKey);
        if (cached) {
          console.log(`✅ Embedding cached (${cached.dimensions} dims)`);
          return cached.embedding;
        }
      }

      // 2. Calcola embedding via OpenAI
      console.log(`🔄 Computing embedding for text (${text.length} chars)`);
      const embedding = await this.computeEmbedding(text, model);

      // 3. Cachea il risultato (TTL: 1 ora)
      const result = {
        embedding,
        text: text.slice(0, 100), // Store first 100 chars for reference
        model,
        dimensions: embedding.length,
        computedAt: new Date().toISOString()
      };

      await cache.set(cacheKey, result, cache.ttl.embeddings);

      return embedding;
    } catch (error) {
      console.error('Embedding cache error:', error);
      throw error;
    }
  }

  /**
   * Calcola embedding usando OpenAI
   */
  static async computeEmbedding(text, model = 'text-embedding-3-small') {
    try {
      const { OpenAI } = require('openai');
      
      const client = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });

      // Limita lunghezza testo a 8000 token (~32000 chars)
      const truncatedText = text.slice(0, 32000);

      const response = await client.embeddings.create({
        model,
        input: truncatedText,
      });

      return response.data[0].embedding;
    } catch (error) {
      console.error('OpenAI embedding error:', error);
      throw error;
    }
  }

  /**
   * Batch embedding con caching
   * Processa array di testi, riutilizza cache dove possibile
   */
  static async getBatchEmbeddingsWithCache(texts, options = {}) {
    try {
      const results = [];
      const textsToCompute = [];
      const indices = [];

      // 1. Prova cache per ogni testo
      for (let i = 0; i < texts.length; i++) {
        const cached = await cache.get(cache.keys.embedding(texts[i]));
        if (cached) {
          results[i] = cached.embedding;
          console.log(`✅ Batch hit [${i}]`);
        } else {
          textsToCompute.push(texts[i]);
          indices.push(i);
        }
      }

      // 2. Se tutti sono in cache, ritorna subito
      if (textsToCompute.length === 0) {
        console.log(`✅ Full batch cache hit (${texts.length}/${texts.length})`);
        return results;
      }

      // 3. Calcola embeddings mancanti con batch API
      console.log(`🔄 Computing ${textsToCompute.length}/${texts.length} embeddings`);
      const embeddings = await this.computeBatchEmbeddings(textsToCompute);

      // 4. Cachea i risultati e ricompila array
      for (let i = 0; i < textsToCompute.length; i++) {
        const embedding = embeddings[i];
        results[indices[i]] = embedding;

        // Cache il risultato
        const result = {
          embedding,
          text: textsToCompute[i].slice(0, 100),
          model: 'text-embedding-3-small',
          dimensions: embedding.length,
          computedAt: new Date().toISOString()
        };
        await cache.set(cache.keys.embedding(textsToCompute[i]), result, cache.ttl.embeddings);
      }

      return results;
    } catch (error) {
      console.error('Batch embedding cache error:', error);
      throw error;
    }
  }

  /**
   * Calcola batch embedding via OpenAI
   */
  static async computeBatchEmbeddings(texts) {
    try {
      const { OpenAI } = require('openai');
      
      const client = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });

      // Limita ogni testo
      const truncated = texts.map(t => t.slice(0, 32000));

      const response = await client.embeddings.create({
        model: 'text-embedding-3-small',
        input: truncated,
      });

      // Ritorna in ordine originale
      return response.data
        .sort((a, b) => a.index - b.index)
        .map(item => item.embedding);
    } catch (error) {
      console.error('OpenAI batch embedding error:', error);
      throw error;
    }
  }

  /**
   * Invalida embedding cache quando testo cambia
   */
  static async invalidateEmbeddingCache(text) {
    try {
      const cacheKey = cache.keys.embedding(text);
      await cache.delete(cacheKey);
      console.log(`🧹 Invalidated embedding cache for text (${text.length} chars)`);
    } catch (error) {
      console.error('Embedding cache invalidation error:', error);
    }
  }

  /**
   * Statistiche su hit/miss embeddings
   */
  static getEmbeddingCacheStats() {
    return {
      ...cache.getStats(),
      service: 'Embedding Cache',
      estimatedCost: this.estimateCost(cache.getStats())
    };
  }

  /**
   * Stima costo OpenAI basato su cache hits
   * text-embedding-3-small: $0.02 per 1M token
   * Assume ~4 token per parola, ~7 chars per token
   */
  static estimateCost(stats) {
    const avgCharsPerEmbedding = 500;
    const tokensPerEmbedding = avgCharsPerEmbedding / 7; // ~71 token
    const costPerToken = 0.02 / 1_000_000;
    
    const missedCost = stats.misses * tokensPerEmbedding * costPerToken;
    const savedCost = stats.hits * tokensPerEmbedding * costPerToken;

    return {
      missedCost: `$${missedCost.toFixed(6)}`,
      savedByCaching: `$${savedCost.toFixed(6)}`,
      totalSaved: `$${(stats.hits * tokensPerEmbedding * costPerToken).toFixed(6)}`,
      recommendation: stats.hits > stats.misses ? '✅ Caching efficace' : '⚠️ Aumentare TTL'
    };
  }
}

module.exports = EmbeddingCacheService;
