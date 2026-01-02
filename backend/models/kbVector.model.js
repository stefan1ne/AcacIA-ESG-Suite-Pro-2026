/**
 * Knowledge Base Vector Model
 * 
 * Schema per memorizzare vettori di testi della Knowledge Base
 * con metadati ricchi per permettere filtri intelligenti nei workflow n8n
 */

const mongoose = require('mongoose');

const KBVectorSchema = new mongoose.Schema(
  {
    // Identificatore univoco per deduplicazione
    externalId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      // Esempi: "pdf-policy-2025-v1", "url-report-catia", "db-compliance-001"
    },

    // Contenuto principale
    text: {
      type: String,
      required: true,
      index: true,
    },

    // Vector embedding (dalla vettorializzazione)
    embedding: {
      type: [Number], // Array di numeri per il vettore
      required: true,
    },

    // Flag se il documento ha bisogno di essere ri-vettorializzato
    needsReVectorization: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Metadati ricchi per filtraggio nei workflow
    metadata: {
      // Informazioni sul file source
      source_filename: {
        type: String,
        required: true,
        index: true,
      },

      source_category: {
        type: String,
        enum: ['normativa', 'best_practice', 'template'],
        required: true,
        index: true,
      },

      source_subcategory: {
        type: String,
        required: true,
        index: true,
      },

      // Classificazione contenuto
      topics: {
        type: [String],
        default: [],
        index: true,
        // Esempi: governance, environmental, social, strategy, materiality, reporting, etc.
      },

      // Compliance types a cui è applicabile questo documento
      applies_to: {
        type: [String],
        enum: ['esrs_mandatory', 'esrs_voluntary', 'benefit_corp'],
        required: true,
        index: true,
        // Esempio: ['esrs_mandatory', 'esrs_voluntary']
      },

      // Lingua del documento
      language: {
        type: String,
        enum: ['IT', 'EN', 'FR', 'DE', 'ES'],
        default: 'IT',
        index: true,
      },

      // Versionamento
      file_version: {
        type: Number,
        default: 1,
      },

      file_hash: {
        type: String,
        unique: true,
        sparse: true,
        // SHA256 hash del file originale per deduplicazione
      },

      // Posizione nel documento originale
      page_number: Number,
      chunk_index: Number,
      chunk_size: Number, // in characters

      // Timestamp della vettorializzazione
      vectorized_at: {
        type: Date,
        default: Date.now,
      },

      // Metadati aggiuntivi
      description: String,
      source_url: String,
      last_updated: Date,
    },

    // Parole chiave estratte automaticamente per ricerca rapida
    keywords: {
      type: [String],
      default: [],
      index: true,
    },

    // Score di rilevanza (usato durante il retrieval)
    relevance_score: {
      type: Number,
      min: 0,
      max: 1,
    },

    // Flag di qualità
    quality_score: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.8,
    },

    // Abilità di ricerca
    is_indexed_for_search: {
      type: Boolean,
      default: true,
      index: true,
    },

    // Tracking
    created_by: String, // 'admin', 'kb-upload-script'
    updated_by: String,
  },
  {
    timestamps: true,
    collection: 'kb_vectors',
  }
);

// Indici per ottimizzare le query comuni
KBVectorSchema.index({ 'metadata.source_category': 1 });
KBVectorSchema.index({ 'metadata.applies_to': 1 });
KBVectorSchema.index({ 'metadata.topics': 1 });
KBVectorSchema.index({ 'metadata.language': 1 });
KBVectorSchema.index({ 'metadata.source_filename': 1 });
KBVectorSchema.index({ 'metadata.applies_to': 1, 'metadata.topics': 1 });
KBVectorSchema.index({ 'metadata.applies_to': 1, 'metadata.language': 1 });
KBVectorSchema.index({ keywords: 1 });

// Indice per ricerca full-text su testo e keywords
KBVectorSchema.index({ text: 'text', keywords: 'text' });

// Metodi utility
KBVectorSchema.methods.matchesComplianceType = function(complianceType) {
  return this.metadata.applies_to.includes(complianceType);
};

KBVectorSchema.methods.matchesTopic = function(topic) {
  return this.metadata.topics.includes(topic);
};

KBVectorSchema.methods.matchesLanguage = function(language) {
  return this.metadata.language === language;
};

// Statics per query comuni
KBVectorSchema.statics.findByComplianceType = function(complianceType, language = 'IT') {
  return this.find({
    'metadata.applies_to': complianceType,
    'metadata.language': language,
    'is_indexed_for_search': true,
  });
};

KBVectorSchema.statics.findByTopic = function(topic, language = 'IT') {
  return this.find({
    'metadata.topics': topic,
    'metadata.language': language,
    'is_indexed_for_search': true,
  });
};

KBVectorSchema.statics.findByCategory = function(category, language = 'IT') {
  return this.find({
    'metadata.source_category': category,
    'metadata.language': language,
    'is_indexed_for_search': true,
  });
};

KBVectorSchema.statics.findRelevant = function(complianceType, topics = [], language = 'IT') {
  const query = {
    'metadata.applies_to': complianceType,
    'metadata.language': language,
    'is_indexed_for_search': true,
  };

  if (topics.length > 0) {
    query['metadata.topics'] = { $in: topics };
  }

  return this.find(query).sort({ relevance_score: -1 });
};

module.exports = mongoose.model('KBVector', KBVectorSchema);
