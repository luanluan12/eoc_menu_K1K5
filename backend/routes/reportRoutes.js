const express = require("express");

const router = express.Router();

const auth = require("../middleware/auth");
const admin = require("../middleware/admin");

const reportController = require("../controllers/reportController");

// ======================================
// Export Excel theo ngày
// ======================================

router.get("/export-daily", auth, admin("admin", "admin_kitchen"), reportController.exportDailyExcel);

router.get("/daily", auth, admin("admin", "admin_kitchen"), reportController.getDailyReport);

router.get("/leftover", auth, admin("admin", "admin_kitchen"), reportController.getLeftoverReport);

router.get("/leftover/export", auth, admin("admin", "admin_kitchen"), reportController.exportLeftoverExcel);

router.get("/invoice", auth, admin("admin", "admin_kitchen"), reportController.getInvoiceReport);

router.get("/invoice/export", auth, admin("admin", "admin_kitchen"), reportController.exportInvoiceExcel);

module.exports = router;
