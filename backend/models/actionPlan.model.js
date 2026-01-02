
const mongoose = require('mongoose');

const ActionItemSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  status: {
    type: String,
    enum: ["todo", "in_progress", "done"],
    default: "todo",
  },
  dueDate: { type: Date, required: true },
  priority: {
    type: String,
    enum: ["critical", "high", "medium", "low"],
    default: "medium",
  },
  category: { type: String },
  timeline: { type: String, enum: ["short", "medium", "long"] },
  expectedImpact: { type: String },
  resources: { type: String },
  kpi: { type: String },
  // Nuovi campi da n8n workflow
  responsibleRole: { type: String },
  successMetrics: [String],
  estimatedBudget: { type: String },
  gapReference: { type: String },
  notes: { type: String },
  linkedDocuments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }]
});

const ActionPlanSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    gapAnalysisId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GapAnalysis",
      required: false
    },
    companyType: {
      type: String,
      required: false
    },
    status: {
      type: String,
      enum: ["draft", "approved"],
      default: "draft",
    },
    items: [ActionItemSchema],
    executiveSummary: { type: String },
    summary: {
      totalActions: { type: Number },
      criticalActions: { type: Number },
      timeline: { type: String }
    },
    generatedAt: { type: Date },
    metadata: { type: Object },
  },
  { timestamps: { createdAt: "generatedAt" } }
);

module.exports = mongoose.model('ActionPlan', ActionPlanSchema);