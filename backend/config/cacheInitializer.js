/**
 * Cache Initialization & Pre-warming
 * 
 * Eseguito al startup del backend per:
 * 1. Inizializzare Redis
 * 2. Pre-cachare normative comuni
 * 3. Creare indici MongoDB
 * 4. Setup monitoraggio cache
 */

const cache = require('../config/cache');
const KBCacheService = require('../services/kbCache.service');
const VectorSearchOptimizer = require('../services/vectorSearchOptimizer.service');

class CacheInitializer {
  /**
   * Esegui all'avvio del backend
   */
  static async initialize() {
    console.log('\n🚀 === CACHE INITIALIZATION === 🚀\n');

    try {
      // Step 1: Inizializza Redis
      console.log('📍 Step 1: Initializing Redis...');
      await cache.initialize();
      console.log('✅ Redis initialized\n');

      // Step 2: Crea indici MongoDB
      console.log('📍 Step 2: Creating MongoDB indexes...');
      await VectorSearchOptimizer.createOptimalIndexes();
      console.log('✅ MongoDB indexes created\n');

      // Step 3: Pre-warm KB cache (DISABLED - requires working embedding service)
      console.log('📍 Step 3: Pre-warming KB cache (disabled - manual trigger available)\n');

      // Step 4: Setup monitoring
      console.log('📍 Step 4: Setting up cache monitoring...');
      this.setupMonitoring();
      console.log('✅ Cache monitoring enabled\n');

      console.log('🎉 === CACHE READY === 🎉\n');
    } catch (error) {
      console.error('❌ Cache initialization error:', error);
      // Non bloccare avvio del server, fallback a memory-only cache
    }
  }

  /**
   * Pre-warm cache in background (non blocking)
   */
  static prewarmCacheAsync() {
    // Non aspettare il completamento
    KBCacheService.prewarmKBCache().catch(error => {
      console.error('⚠️ Prewarm error:', error);
    });
  }

  /**
   * Setup monitoring cache con interval
   */
  static setupMonitoring() {
    // Log cache stats ogni 5 minuti
    setInterval(() => {
      const stats = cache.getStats();
      console.log('\n📊 === CACHE STATISTICS (every 5min) === 📊');
      console.log(`   Hits: ${stats.hits} | Misses: ${stats.misses} | Hit Ratio: ${stats.hitRatio}`);
      console.log(`   Sets: ${stats.sets} | In-Memory Size: ${stats.inMemorySize}`);
      console.log(`   Target Hit Ratio: ${stats.targetHitRatio}`);
      console.log('');
    }, 5 * 60 * 1000); // 5 minuti

    // Detailed stats ogni 30 minuti
    setInterval(() => {
      const kbStats = KBCacheService.getKBCacheStats();
      console.log('\n📈 === DETAILED KB CACHE STATS === 📈');
      console.log(JSON.stringify(kbStats, null, 2));
      console.log('');
    }, 30 * 60 * 1000); // 30 minuti
  }

  /**
   * Health check endpoint
   */
  static getHealthStatus() {
    const stats = cache.getStats();
    const recommendations = KBCacheService.getCacheRecommendations(stats);

    return {
      status: stats.hitRatio >= 80 ? 'healthy' : stats.hitRatio >= 50 ? 'degraded' : 'poor',
      metrics: {
        hitRatio: stats.hitRatio,
        totalOperations: stats.total,
        inMemorySize: `${stats.inMemorySize}/${500}`,
        redisConnected: cache.redisClient ? 'yes' : 'no (fallback to memory)'
      },
      recommendations,
      suggestions: {
        if_poor: [
          '1. Aumentare TTL per KB (da 1h a 4-6h)',
          '2. Verificare che Redis sia connesso',
          '3. Analizzare pattern di query'
        ],
        if_degraded: [
          '1. Monitorare trend hit ratio',
          '2. Pre-warm cache con query comuni',
          '3. Ottimizzare topK in vector search'
        ]
      }
    };
  }
}

module.exports = CacheInitializer;
