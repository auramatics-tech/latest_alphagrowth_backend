import prisma from '../client';

interface GTMData {
  goals:   string;
  gtmName: string;
  mainObjectives?: string;
  targetCount: number;
  targetTimeFrameInDays: number;
  targetAudienceICPId: string;
  keyCustomerPainPoint?: string;
  coreValueProposition?: string;
  businessId: string;
  gtmDuration? : number;
}

const createGTMStrategy = async (data: GTMData) => {
  return await prisma.gTMStrategy.create({
    data,
    include: {
      business: true,
      icp: true,
    },
  });
};

const findGTMStrategiesByBusinessId = async (businessId: string) => {
  return await prisma.gTMStrategy.findMany({
    where: { businessId },
    include: {
      business: true,
      icp: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
};

const findGTMStrategyById = async (id: string) => {
  return await prisma.gTMStrategy.findUnique({
    where: { id },
    include: {
      business: true,
      icp: true,
    },
  });
};

const bupdateGTMStrategy = async (id: string, data: Partial<GTMData>) => {
  console.log("jj---------",data);

  return await prisma.gTMStrategy.update({
    where: { id },
    data,
    include: {
      business: true,
      icp: true,
    },
  });
};

const updateGTMStrategy = async (id: string, data: Partial<GTMData>) => {
  console.log("jj---------", data);

  // Filter out undefined or null properties from the data object
  const filteredData: any = {};

  // Check for each property and add it to filteredData if it's defined
  if (data.gtmName) filteredData.gtmName = data.gtmName;
  if (data.mainObjectives) filteredData.mainObjectives = data.mainObjectives;
  if (data.targetCount ) filteredData.targetCount = data.targetCount;
  if (data.targetTimeFrameInDays ) filteredData.targetTimeFrameInDays = data.targetTimeFrameInDays;
  if (data.keyCustomerPainPoint) filteredData.keyCustomerPainPoint = data.keyCustomerPainPoint;
  if (data.coreValueProposition ) filteredData.coreValueProposition = data.coreValueProposition;
  if (data.goals ) filteredData.goals = JSON.stringify(data.goals);
  if (data.gtmDuration ) filteredData.gtmDuration = data.gtmDuration;
 console.log("filteredData---------", filteredData);
  // Now, proceed to update only the fields that are present in filteredData
  return await prisma.gTMStrategy.update({
    where: { id },
    data: filteredData,
    include: {
      business: true,
      icp: true,
    },
  });
};


const deleteGTMStrategy = async (id: string) => {
  return await prisma.gTMStrategy.delete({
    where: { id },
  });
};

const findGTMStrategiesByUserId = async (userId: string) => {
  return await prisma.gTMStrategy.findMany({
    where: {
      business: {
        userId,
      },
    },
    include: {
      business: true,
      icp: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
};

const findGTMStrategiesByICPId = async (icpId: string) => {
  return await prisma.gTMStrategy.findMany({
    where: { targetAudienceICPId: icpId },
    include: {
      business: true,
      icp: true,
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
};

const GTMService = {
  createGTMStrategy,
  findGTMStrategiesByBusinessId,
  findGTMStrategyById,
  updateGTMStrategy,
  deleteGTMStrategy,
  findGTMStrategiesByUserId,
  findGTMStrategiesByICPId,
};

export default GTMService;
