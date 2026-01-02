const mongoose = require('mongoose');

const gapAnalysisSchema = new mongoose.Schema({
  auditId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Audit',
    required: true,
    index: true
  },
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    index: true
  },
  companyName: {
    type: String,
    required: true
  },
  consultantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false,
    default: null
  },
  consultantName: {
    type: String,
    required: false,
    default: 'Automated (n8n)'
  },
  title: {
    type: String,
    required: true,
    default: 'GAP Analysis Report'
  },
  content: {
    type: String,
    required: true,
    default: ''
  },
  // Lingua della GAP Analysis
  language: {
    type: String,
    enum: ['it', 'en'],
    default: 'it'
  },
  // Riepilogo dell'audit
  auditSummary: {
    type: String,
    default: ''
  },
  // Categorie dell'audit
  categories: [String],
  // Struttura del documento per parsing/editing
  sections: [{
    title: String,
    content: String,
    priority: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      default: 'medium'
    },
    category: String,
    recommendations: [String],
    gaps: [String]
  }],
  // Gap critici identificati
  criticalGaps: [{
    title: String,
    description: String,
    priority: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      default: 'high'
    },
    section: String,
    timeline: String,
    impact: String
  }],
  // Timeline di azioni
  timeline: {
    immediate: String,
    shortTerm: String,
    mediumTerm: String,
    longTerm: String
  },
  // Riepilogo della GAP Analysis
  summary: {
    totalGaps: Number,
    criticalCount: Number,
    highCount: Number,
    mediumCount: Number,
    lowCount: Number,
    overallRiskLevel: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      default: 'medium'
    },
    compliancePercentage: Number
  },
  // Metadata sulla generazione
  generatedBy: {
    type: String,
    enum: ['ai', 'manual'],
    default: 'ai'
  },
  aiModel: {
    type: String,
    default: 'gpt-4'
  },
  // Status
  status: {
    type: String,
    enum: ['draft', 'generated', 'reviewed', 'approved', 'archived'],
    default: 'generated'
  },
  // Date
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  generatedAt: {
    type: Date,
    default: Date.now
  },
  approvedAt: Date,
  approvedBy: mongoose.Schema.Types.ObjectId,
  // Tracking
  reviewComments: String,
  tags: [String],
  // KB references used for generation
  kbSourcesUsed: [{
    documentName: String,
    category: String,
    chunkCount: Number
  }]
}, {
  timestamps: true,
  collection: 'gap_analysis'
});

// Index per ricerche comuni
gapAnalysisSchema.index({ companyId: 1, createdAt: -1 });
gapAnalysisSchema.index({ auditId: 1 });
gapAnalysisSchema.index({ status: 1 });
gapAnalysisSchema.index({ consultantId: 1 });

module.exports = mongoose.model('GapAnalysis', gapAnalysisSchema);
