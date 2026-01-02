/**
 * Cache Configuration & Strategy
 * 
 * Strategia di caching per la soluzione RAG ESG:
 * 1. Redis: Cache distribuito per normative e templates (TTL: 24h)
 * 2. In-Memory LRU: Embeddings delle query ricorrenti (TTL: 1h)
 * 3. MongoDB: Vector search con indici ottimizzati
 * 4. Pre-warming: Carica normative comuni al startup
 */

let redis;
try {
  redis = require('redis');
} catch (error) {
  console.warn('⚠️ Redis module not available, using memory-only cache');
  redis = null;
}

class CacheManager {
  constructor() {
    this.redisClient = null;
    this.inMemoryCache = new Map();
    this.cacheStats = {
      hits: 0,
      misses: 0,
      sets: 0
    };
    this.maxInMemorySize = 500; // Max embeddings in memory (LRU)
  }

  /**
   * Inizializza Redis client
   */
  async initialize() {
    try {
      // Se redis non è disponibile, usa solo in-memory cache
      if (!redis) {
        console.warn('⚠️ Redis not available, using memory-only cache');
        this.redisClient = null;
        return;
      }

      this.redisClient = redis.createClient({
        host: process.env.REDIS_HOST || 'redis',
        port: process.env.REDIS_PORT || 6379,
        retry_strategy: (options) => {
          if (options.error && options.error.code === 'ECONNREFUSED') {
            return new Error('Redis connection refused');
          }
          if (options.total_retry_time > 1000 * 60 * 60) {
            return new Error('Retry time exhausted');
          }
          return Math.min(options.attempt * 100, 3000);
        }
      });

      this.redisClient.on('error', (err) => {
        console.error('Redis error:', err);
      });

      this.redisClient.on('connect', () => {
        console.log('✅ Redis connected for caching');
      });

      await this.redisClient.ping();
    } catch (error) {
      console.warn('⚠️ Redis unavailable, using in-memory cache only:', error.message);
      this.redisClient = null;
    }
  }

  /**
   * Cache keys builder
   */
  static keys = {
    // Normative e templates (stable, long TTL)
    kbTemplate: (templateId) => `kb:template:${templateId}`,
    kbChunks: (topic) => `kb:chunks:${topic}`, // Topic: GRI, ESRS, SDG, etc
    kbQuery: (queryHash) => `kb:query:${queryHash}`,
    
    // Company data (medium TTL)
    companyDocs: (companyId) => `company:docs:${companyId}`,
    companyVectors: (companyId) => `company:vectors:${companyId}`,
    
    // Embeddings (short TTL, high volume)
    embedding: (text) => `emb:${text.slice(0, 50).replace(/\s+/g, '_')}`,
    
    // Audit results (medium TTL)
    auditResult: (auditId) => `audit:${auditId}`,
    
    // Report context (short TTL, regenerated often)
    reportContext: (companyId, type) => `report:ctx:${companyId}:${type}`
  };

  /**
   * TTL Configuration per tipo di dato
   */
  static ttl = {
    normatives: 86400,      // 24 ore - Normative cambiano raramente
    templates: 86400,       // 24 ore
    embeddings: 3600,       // 1 ora - Query simili possono essere cachate
    companyData: 3600,      // 1 ora - Dati aziendali cambiano moderatamente
    auditResults: 7200,     // 2 ore - Risultati audit stabili
    reportContext: 1800,    // 30 min - Contesto report generato spesso
  };

  /**
   * GET: Prova Redis, fallback su in-memory
   */
  async get(key) {
    try {
      // Prova Redis
      if (this.redisClient) {
        const value = await new Promise((resolve, reject) => {
          this.redisClient.get(key, (err, data) => {
            if (err) reject(err);
            resolve(data ? JSON.parse(data) : null);
          });
        });

        if (value) {
          this.cacheStats.hits++;
          console.log(`✅ Cache HIT (Redis): ${key}`);
          return value;
        }
      }

      // Fallback: in-memory
      if (this.inMemoryCache.has(key)) {
        const cached = this.inMemoryCache.get(key);
        if (Date.now() < cached.expiry) {
          this.cacheStats.hits++;
          console.log(`✅ Cache HIT (Memory): ${key}`);
          return cached.value;
        } else {
          this.inMemoryCache.delete(key);
        }
      }

      this.cacheStats.misses++;
      console.log(`❌ Cache MISS: ${key}`);
      return null;
    } catch (error) {
      console.error('Cache GET error:', error);
      return null;
    }
  }

  /**
   * SET: Prova Redis, fallback su in-memory
   */
  async set(key, value, ttl = 3600) {
    try {
      this.cacheStats.sets++;

      // Prova Redis
      if (this.redisClient) {
        await new Promise((resolve, reject) => {
          this.redisClient.setex(key, ttl, JSON.stringify(value), (err) => {
            if (err) reject(err);
            resolve();
          });
        });
        console.log(`💾 Set Redis cache: ${key} (TTL: ${ttl}s)`);
        return;
      }

      // Fallback: in-memory LRU
      if (this.inMemoryCache.size >= this.maxInMemorySize) {
        const firstKey = this.inMemoryCache.keys().next().value;
        this.inMemoryCache.delete(firstKey);
        console.log(`🗑️ Evicted from memory cache: ${firstKey}`);
      }

      this.inMemoryCache.set(key, {
        value,
        expiry: Date.now() + ttl * 1000
      });
      console.log(`💾 Set memory cache: ${key} (TTL: ${ttl}s)`);
    } catch (error) {
      console.error('Cache SET error:', error);
    }
  }

  /**
   * DELETE
   */
  async delete(key) {
    try {
      if (this.redisClient) {
        await new Promise((resolve, reject) => {
          this.redisClient.del(key, (err) => {
            if (err) reject(err);
            resolve();
          });
        });
      }
      this.inMemoryCache.delete(key);
      console.log(`🗑️ Deleted cache: ${key}`);
    } catch (error) {
      console.error('Cache DELETE error:', error);
    }
  }

  /**
   * CLEAR: Invalida cache per company (quando cambia)
   */
  async invalidateCompanyCache(companyId) {
    try {
      const keys = [
        CacheManager.keys.companyDocs(companyId),
        CacheManager.keys.companyVectors(companyId),
        CacheManager.keys.reportContext(companyId, 'sustainability'),
        CacheManager.keys.reportContext(companyId, 'impact')
      ];

      for (const key of keys) {
        await this.delete(key);
      }

      console.log(`🧹 Invalidated all cache for company: ${companyId}`);
    } catch (error) {
      console.error('Cache invalidation error:', error);
    }
  }

  /**
   * GET STATS: Metriche hit/miss ratio
   */
  getStats() {
    const total = this.cacheStats.hits + this.cacheStats.misses;
    const hitRatio = total > 0 ? ((this.cacheStats.hits / total) * 100).toFixed(2) : 0;

    return {
      hits: this.cacheStats.hits,
      misses: this.cacheStats.misses,
      total,
      hitRatio: `${hitRatio}%`,
      sets: this.cacheStats.sets,
      inMemorySize: this.inMemoryCache.size,
      targetHitRatio: '80%'
    };
  }

  /**
   * RESET STATS
   */
  resetStats() {
    this.cacheStats = { hits: 0, misses: 0, sets: 0 };
    console.log('📊 Cache stats reset');
  }
}

// Crea e esponi istanza singleton
const cacheInstance = new CacheManager();
module.exports = cacheInstance;
module.exports.keys = CacheManager.keys;
module.exports.ttl = CacheManager.ttl;
