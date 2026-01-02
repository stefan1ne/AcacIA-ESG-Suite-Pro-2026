const express = require("express");
const {
  getDashboardData,
  getConsultantGlobalDashboard,
  getAdminGlobalDashboard,
} = require("../controllers/dashboard.controller");
const { protect, authorize } = require("../middleware/auth.middleware");

const router = express.Router();

router.use(protect);

router.get(
  "/consultant-global",
  authorize("consultant"),
  getConsultantGlobalDashboard
);
router.get("/admin-global", authorize("admin"), getAdminGlobalDashboard);
router.get("/", getDashboardData);

module.exports = router;