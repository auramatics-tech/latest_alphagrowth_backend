import prisma from '../client';
import { BusinessType } from '@prisma/client';

const createBusiness = async (data: {
  userId: string;
  websiteUrl: string;
  companyName: string;
  summary?: string;
  industry?: string;
  valueProposition?: string;
  businessType: BusinessType;
}) => {
  return await prisma.business.create({
    data,
    include: {
      keyProductsOrServices: true,
      icps: true,
      GTMStrategy: true,
    },
  });
};

const findBusinessByDomain = async (websiteUrl: string, userId?: string) => {
  return await prisma.business.findFirst({
    where: {
      websiteUrl,
      ...(userId && { userId: userId })  // Only add `id` filter if `businessId` is provided
    },
    include: {
      keyProductsOrServices: true,
      icps: true,
      GTMStrategy: true,
    },
  });
};

const findBusinessById = async (id?: string) => {
  return await prisma.business.findFirst({
    where: {
      id
    },
    include: {
      keyProductsOrServices: true,
      icps: true,
      GTMStrategy: true,
    },
  });
};

const findBusinessesByUserId = async (userId: string, businessId?: string) => {
  return await prisma.business.findMany({
    where: {
      userId,
      ...(businessId && { id: businessId })  // Only add `id` filter if `businessId` is provided

    },
    include: {
      keyProductsOrServices: true,
      icps: true,
      GTMStrategy: true,
    },
  });
};

const updateBusiness = async (id: string, data: Partial<{
  Services?: string[],
  companyName: string;
  summary: string;
  industry: string;
  valueProposition: string;
  businessType: BusinessType;
}>) => {

  if (data.Services && Array.isArray(data.Services)) {
    await saveProductServices(id, data.Services);
  }
  const updateData: any = {};
  if (data.industry !== undefined) updateData.industry = data.industry;
  if (data.valueProposition !== undefined) updateData.valueProposition = data.valueProposition;
  if (data.companyName !== undefined) updateData.companyName = data.companyName;
  if (data.summary !== undefined) updateData.summary = data.summary;
  if (data.businessType !== undefined) updateData.businessType = data.businessType;

  return await prisma.business.update({
    where: { id },
    data: updateData,
    include: {
      keyProductsOrServices: true,
      icps: true,
      GTMStrategy: true,
    },
  });
};

export const saveProductServices = async (businessId: string, productNames: string[]) => {
  // 1. Delete existing ProductService entries for the business
  await prisma.productService.deleteMany({
    where: { businessId },
  });

  // 2. Prepare new data
  const data = productNames.map((name) => ({
    businessId,
    name,
  }));

  // 3. Insert new entries
  return await prisma.productService.createMany({ data });
};

const createProductService = async (businessId: string, name: string) => {
  return await prisma.productService.create({
    data: {
      businessId,
      name,
    },
  });
};

const createMultipleProductServices = async (businessId: string, products: string[]) => {
  const productData = products.map(name => ({
    businessId,
    name,
  }));
  await prisma.productService.deleteMany({
    where: { businessId },
  });
  return await prisma.productService.createMany({
    data: productData,
  });
};

const BusinessService = {
  createBusiness,
  findBusinessByDomain,
  findBusinessesByUserId,
  updateBusiness,
  createProductService,
  createMultipleProductServices,
  findBusinessById
};

export default BusinessService;
