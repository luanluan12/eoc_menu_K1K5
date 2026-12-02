const express = require("express");
const router = express.Router();
const multer = require("multer");

const auth = require("../middleware/auth");
const admin = require("../middleware/admin");
const { uploadMenuImage } = require("../services/r2Storage");
const menuController = require("../controllers/menuController");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, callback) => {
    if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      return callback(null, true);
    }

    return callback(new Error("Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP."));
  },
});

const uploadImagesToR2 = async (req, res, next) => {
  try {
    req.files = await Promise.all(
      (req.files || []).map(async (file) => {
        const uploaded = await uploadMenuImage(file);

        // Giữ cấu trúc cũ để menuController không cần thay đổi luồng tạo ảnh.
        return {
          ...file,
          path: uploaded.image,
          filename: uploaded.imagePublicId,
        };
      }),
    );

    next();
  } catch (err) {
    next(err);
  }
};

router.post(
  "/",
  auth,
  admin("admin"),
  upload.any(),
  uploadImagesToR2,
  menuController.createMenu,
);

router.get("/", auth, admin("admin"), menuController.getMenus);

router.get("/week", auth, menuController.getWeekMenu);

router.put(
  "/:id",
  auth,
  admin("admin"),
  upload.any(),
  uploadImagesToR2,
  menuController.updateMenu,
);

router.delete("/:id", auth, admin("admin"), menuController.deleteMenu);

router.put(
  "/publish/:id",
  auth,
  admin("admin"),
  menuController.publishMenu,
);

router.put(
  "/:id/days/:dayId/ordering",
  auth,
  admin("admin"),
  menuController.setDayOrderingClosed,
);

router.get("/:id", auth, admin("admin"), menuController.getMenuById);

// Keep upload errors in the same JSON format as controller errors so the
// admin UI can show the actual reason instead of a generic update failure.
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE"
      ? "Ảnh món ăn vượt quá giới hạn 5 MB."
      : "Không thể đọc ảnh món ăn. Vui lòng kiểm tra định dạng ảnh.";
    return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      success: false,
      message,
    });
  }

  if (err.message === "Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.") {
    return res.status(400).json({ success: false, message: err.message });
  }

  console.error("Menu upload failed:", err);
  return res.status(503).json({
    success: false,
    message: "Không tải được ảnh menu lên kho lưu trữ. Vui lòng thử lại sau.",
  });
});

module.exports = router;
