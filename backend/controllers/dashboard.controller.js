const User = require("../models/user.model.js");
const Document = require("../models/document.model.js");
const ActionPlan = require("../models/actionPlan.model.js");
const Report = require("../models/report.model.js");
const Audit = require("../models/audit.model.js");

const getCompanyIdForUser = (req) => {
  if (req.user.role === "company" || req.user.role === "admin") {
    // Admin might view a company's dashboard
    return req.query.companyId || req.user._id;
  }
  if (req.user.role === "consultant") {
    return req.query.companyId;
  }
  return null;
};

// @desc    Get dashboard data for a single company
// @route   GET /api/dashboard
// @access  Private
exports.getDashboardData = async (req, res) => {
  const companyId = getCompanyIdForUser(req);
  if (!companyId) {
    return res.status(400).json({ message: "A company ID is required." });
  }

  // Security check for consultant
  if (req.user.role === "consultant") {
    const company = await User.findById(companyId);
    if (
      !company ||
      company.consultantId.toString() !== req.user._id.toString()
    ) {
      return res
        .status(403)
        .json({ message: "Not authorized to view this company's dashboard." });
    }
  }

  try {
    const documentsUploaded = await Document.countDocuments({ companyId });
    const reportsGenerated = await Report.countDocuments({
      companyId,
      status: "approved",
    });

    const plan = await ActionPlan.findOne({ companyId });
    let actionPlanProgress = 0;
    if (plan && plan.items.length > 0) {
      const doneItems = plan.items.filter(
        (item) => item.status === "done"
      ).length;
      actionPlanProgress = Math.round((doneItems / plan.items.length) * 100);
    }

    const audit = await Audit.findOne({ companyId });
    const auditStatus = audit ? audit.status : "not_started";
    const auditDueDate = audit ? audit.dueDate : null;

    res.json({
      auditStatus,
      auditDueDate,
      documentsUploaded,
      actionPlanProgress,
      reportsGenerated,
    });
  } catch (error) {
    console.error("Dashboard data error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @desc    Get global dashboard data for a consultant
// @route   GET /api/dashboard/consultant-global
// @access  Private (Consultant)
exports.getConsultantGlobalDashboard = async (req, res) => {
  try {
    const myCompanies = await User.find({
      consultantId: req.user._id,
      role: "company",
    });
    const totalCompanies = myCompanies.length;

    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    const renewalReminders = myCompanies
      .filter(
        (c) => c.renewalDate && new Date(c.renewalDate) <= thirtyDaysFromNow
      )
      .map((c) => ({
        _id: c._id,
        companyName: c.companyName,
        renewalDate: c.renewalDate,
      }))
      .sort(
        (a, b) =>
          new Date(a.renewalDate).getTime() - new Date(b.renewalDate).getTime()
      );

    res.json({
      totalCompanies,
      renewalReminders,
    });
  } catch (error) {
    console.error("Consultant global dashboard error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// @desc    Get global dashboard data for an admin
// @route   GET /api/dashboard/admin-global
// @access  Private (Admin)
exports.getAdminGlobalDashboard = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({ role: { $ne: "admin" } });
    const totalCompanies = await User.countDocuments({ role: "company" });
    const totalConsultants = await User.countDocuments({ role: "consultant" });

    // Find internal consultants
    const internalConsultants = await User.find({
      role: "consultant",
      isInternal: true,
    }).select("_id");
    const internalConsultantIds = internalConsultants.map((c) => c._id);

    // Find companies managed by internal consultants
    const internalRenewals = await User.find({
      role: "company",
      consultantId: { $in: internalConsultantIds },
    }).sort({ renewalDate: 1 });

    res.json({
      totalUsers,
      totalCompanies,
      totalConsultants,
      internalRenewals,
    });
  } catch (error) {
    console.error("Admin global dashboard error:", error);
    res.status(500).json({ message: "Server error" });
  }
};