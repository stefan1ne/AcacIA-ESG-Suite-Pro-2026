/**
 * Cache Performance Monitoring Middleware
 * 
 * Monitora:
 * - Tempo di risposta API
 * - Hit/miss ratio
 * - Memory usage
 * - Query patterns
 */

const cache = require('../config/cache');

class CachePerformanceMiddleware {
  /**
   * Middleware Express per monitorare performance
   */
  static monitor() {
    return (req, res, next) => {
      // Salva timestamp inizio
      req.startTime = Date.now();
      req.cacheStats = {
        hitsBefore: cache.cacheStats.hits,
        missesBefore: cache.cacheStats.misses
      };

      // Intercetta res.json per logare stats
      const originalJson = res.json;
      res.json = function(data) {
        const responseTime = Date.now() - req.startTime;
        const hitsAfter = cache.cacheStats.hits;
        const missesAfter = cache.cacheStats.misses;
        const cacheHits = hitsAfter - req.cacheStats.hitsBefore;
        const cacheMisses = missesAfter - req.cacheStats.missesBefore;

        // Log solo se cache è stato usato
        if (cacheHits + cacheMisses > 0) {
          console.log(`
  📊 API Performance: ${req.method} ${req.path}
     Response time: ${responseTime}ms
     Cache hits: ${cacheHits} | misses: ${cacheMisses}
     Hit ratio: ${cacheHits + cacheMisses > 0 ? ((cacheHits / (cacheHits + cacheMisses)) * 100).toFixed(1) : 0}%
          `);
        }

        // Aggiungi headers di performance
        res.set('X-Response-Time', responseTime);
        res.set('X-Cache-Hits', cacheHits);
        res.set('X-Cache-Misses', cacheMisses);

        return originalJson.call(this, data);
      };

      next();
    };
  }

  /**
   * Endpoint diagnostico per cache stats
   */
  static statsEndpoint() {
    return (req, res) => {
      const stats = cache.getStats();
      const recommendations = this.getRecommendations(stats);

      res.json({
        timestamp: new Date().toISOString(),
        cache: {
          ...stats,
          redisStatus: cache.redisClient ? 'connected' : 'offline (fallback)',
          inMemoryCacheCapacity: `${stats.inMemorySize}/500`
        },
        recommendations,
        health: this.getHealthStatus(stats)
      });
    };
  }

  /**
   * Endpoint per invalidare cache (admin only)
   */
  static resetCacheEndpoint() {
    return async (req, res) => {
      try {
        // Solo admin o system
        if (req.user && req.user.role !== 'admin') {
          return res.status(403).json({ message: 'Only admin can reset cache' });
        }

        const { type = 'all', companyId = null } = req.body;

        if (type === 'all') {
          cache.resetStats();
          console.log('🧹 Full cache reset');
          res.json({ message: 'Cache completely reset' });
        } else if (type === 'company' && companyId) {
          const kbCache = require('../services/kbCache.service');
          await kbCache.invalidateKBCache();
          console.log(`🧹 Cache reset for company: ${companyId}`);
          res.json({ message: `Cache reset for company ${companyId}` });
        } else {
          res.status(400).json({ message: 'Invalid reset type' });
        }
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    };
  }

  /**
   * Recommendations basate su metriche
   */
  static getRecommendations(stats) {
    const recs = [];
    const hitRatio = parseFloat(stats.hitRatio);

    if (hitRatio < 30) {
      recs.push('🔴 CRITICAL: Hit ratio molto basso. Aumentare TTL o pre-warming');
    } else if (hitRatio < 60) {
      recs.push('🟡 LOW: Hit ratio sotto 60%. Considera aumentare TTL');
    } else if (hitRatio >= 80) {
      recs.push('🟢 EXCELLENT: Hit ratio >80%. Cache ben configurato');
    }

    if (stats.inMemorySize > 450) {
      recs.push('⚠️ In-memory cache quasi pieno. Verificare Redis connessione');
    }

    if (stats.sets > 1000 && hitRatio < 50) {
      recs.push('⚠️ Molti SET ma pochi HIT. Query troppo diverse?');
    }

    return recs;
  }

  /**
   * Health status
   */
  static getHealthStatus(stats) {
    const hitRatio = parseFloat(stats.hitRatio);

    if (hitRatio >= 80) {
      return { status: 'healthy', color: 'green' };
    } else if (hitRatio >= 50) {
      return { status: 'degraded', color: 'yellow' };
    } else {
      return { status: 'poor', color: 'red' };
    }
  }

  /**
   * Slow query logging
   */
  static logSlowQueries(threshold = 500) {
    return (req, res, next) => {
      const startTime = Date.now();

      const originalJson = res.json;
      res.json = function(data) {
        const duration = Date.now() - startTime;
        if (duration > threshold) {
          console.warn(`
  ⚠️ SLOW QUERY: ${req.method} ${req.path}
     Duration: ${duration}ms (threshold: ${threshold}ms)
     Query: ${JSON.stringify(req.query).slice(0, 200)}
          `);
        }
        return originalJson.call(this, data);
      };

      next();
    };
  }
}

module.exports = CachePerformanceMiddleware;
