import multer from "multer"
import fs from "fs"
import path from "path"
import { ApiError } from "../utils/ApiError.js"

const tempDir = "./public/temp"

// make sure the temp folder exists (git does not keep empty folders)
fs.mkdirSync(tempDir, { recursive: true })

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, tempDir)
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    const extension = path.extname(file.originalname).toLowerCase()
    cb(null, uniqueSuffix + extension)
  }
})

const imageFilter = (req, file, cb) => {
  if (file.mimetype && file.mimetype.startsWith("image/")) {
    cb(null, true)
  } else {
    cb(new ApiError(400, "Only image files are allowed"))
  }
}

export const upload = multer({ 
    storage,
    fileFilter: imageFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5 MB per file
})