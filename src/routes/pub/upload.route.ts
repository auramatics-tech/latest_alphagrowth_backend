import express, { Request, Response } from 'express';
import upload from '../../middlewares/upload'; // handles file storage
import httpStatus from 'http-status';

const router = express.Router();

/**
 * @route   POST /v1/upload-audio
 * @desc    Upload a single audio file
 * @access  Public or Protected (adjust as needed)
 */
router.post(
  '/upload-audio',
  upload.single('audio'), // 'audio' is the field name in FormData
  (req: Request, res: Response): void => {
    if (!req.file) {
      res.status(httpStatus.BAD_REQUEST).json({
        success: false,
        message: 'No file uploaded'
      });
      return;
    }

    res.status(httpStatus.OK).json({
      success: true,
      message: 'File uploaded successfully',
      filename: req.file.filename,
      path: `${process.env.BASE_URL}/uploads/audiofiles/${req.file.filename}`
    });
  }
);

export default router;
