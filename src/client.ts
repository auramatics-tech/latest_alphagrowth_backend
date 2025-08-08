import { PrismaClient } from '@prisma/client';
import config from './config/config';

declare global {
  // Allow reuse of Prisma client in development to avoid "too many connections"
  var prisma: PrismaClient | undefined;
}

const prisma = global.prisma || new PrismaClient();

if (config.env === 'development') {
  global.prisma = prisma;
}

export default prisma;
