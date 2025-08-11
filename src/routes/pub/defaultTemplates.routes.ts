import { Router } from 'express';
import { DefaultTemplatesController, upload } from '../../controllers/defaultTemplates.controller';
import validate from '../../middlewares/validate';
import {
  createTemplateSchema,
  deleteTemplateSchema,
} from '../../validations/defaultTemplates.validation';

const router = Router();
const defaultTemplatesController = new DefaultTemplatesController();

// Create a new template
router.post(
  '/',
  upload.single('file'),
  validate(createTemplateSchema),
  (req, res) => defaultTemplatesController.create(req, res)
);

// Get all templates
router.get(
  '/',
  (req, res) => defaultTemplatesController.list(req, res)
);

// Delete (soft) a template
router.delete(
  '/:id',
  validate(deleteTemplateSchema),
  (req, res) => defaultTemplatesController.delete(req, res)
);

export default router; 