import { Request, Response } from 'express';
import prisma from '../client';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Configure multer for file upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/templates';
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

export const upload = multer({
  storage: storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];
    if (!allowedTypes.includes(file.mimetype)) {
      cb(new Error('Invalid file type. Only JPEG, PNG and GIF are allowed'));
      return;
    }
    cb(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

export class DefaultTemplatesController {
  // Create a new template
  async create(req: Request, res: Response): Promise<void> {
    try {
      const { name } = req.body;
      const imageFile = req.file;

      // If no file was uploaded, use the images URL from the body
      const imagePath = imageFile 
        ? `${req.protocol}://${req.get('host')}/uploads/templates/${imageFile.filename}`
        : req.body.images || null;

      const template = await prisma.defaultTemplates.create({
        data: {
          name,
          images: imagePath,
        },
      });

      res.status(201).json({
        message: 'Template created successfully',
        data: template,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          res.status(409).json({ error: 'Template with this name already exists' });
          return;
        }
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Get all templates (with pagination and filters)
  async list(req: Request, res: Response): Promise<void> {
    try {
      const page = Number(req.query.page) || 1;
      const limit = Number(req.query.limit) || 10;
      const search = req.query.search as string;
      const skip = (page - 1) * limit;

      // Build where condition
      const where: Prisma.DefaultTemplatesWhereInput = {
        deleted_at: null,
        ...(search && {
          name: {
            contains: search,
            mode: 'insensitive'
          }
        })
      };

      // Get total count for pagination
      const total = await prisma.defaultTemplates.count({ where });

      // Get templates
      const templates = await prisma.defaultTemplates.findMany({
        where,
        orderBy: {
          created_at: 'desc'
        },
        skip,
        take: limit,
      });

      res.status(200).json({
        message: 'Templates retrieved successfully',
        data: {
          templates,
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
          }
        }
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Soft delete a template
  async delete(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      // Check if template exists and is not already deleted
      const existingTemplate = await prisma.defaultTemplates.findFirst({
        where: {
          id,
          deleted_at: null
        }
      });

      if (!existingTemplate) {
        res.status(404).json({
          message: 'Template not found or already deleted'
        });
        return;
      }

      // Perform soft delete
      await prisma.defaultTemplates.update({
        where: {
          id: existingTemplate.id
        },
        data: {
          deleted_at: new Date(),
          updated_at: new Date()
        }
      });

      res.status(200).json({
        message: 'Template deleted successfully'
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
} 