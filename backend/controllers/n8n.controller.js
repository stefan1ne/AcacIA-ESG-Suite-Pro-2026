const axios = require('axios');

/**
 * Proxy controller for n8n webhooks
 * Forwards requests from frontend to n8n, bypassing CORS issues
 */

exports.triggerGapAnalysisWebhook = async (req, res) => {
  try {
    const payload = req.body;
    
    // n8n webhook URL (via Docker network)
    // Use environment-based webhook URL (test or production)
    const n8nWebhookUrl = process.env.N8N_GAP_ANALYSIS_WEBHOOK_URL || 
      'http://n8n:5678/webhook-test/generate-gap-analysis';

    console.log('🔗 Forwarding GAP Analysis request to n8n:', n8nWebhookUrl);
    console.log('📦 Payload auditId:', payload.auditId, 'companyId:', payload.companyId);
    console.log('🌐 Language:', payload.language || 'it (default)');

    // ===== ASPETTA CHE N8N FINISCA (con timeout lungo) =====
    // Il client aspetta la risposta dal backend prima di fare polling
    const response = await axios.post(n8nWebhookUrl, payload, {
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 600000 // 10 minuti timeout per let completamento
    });

    console.log('✅ n8n workflow completed:', response.status);
    
    // Ritorna il risultato al frontend
    res.status(200).json({
      success: true,
      message: 'GAP Analysis generation completed successfully',
      data: response.data,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Error in n8n proxy:', error.message);
    
    // Se è timeout, comunica che il processo è ancora in corso
    if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
      console.warn('⏱️ Request timeout - n8n may still be processing');
      return res.status(408).json({
        success: false,
        message: 'Generation taking longer than expected. Please check back in a moment.',
        error: 'TIMEOUT'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Failed to generate GAP Analysis',
      error: error.message
    });
  }
};
