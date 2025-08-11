
import prisma from '../client';

export const findAudienceByUserId = async (userId: string, campaignId?: string) => {
  // If campaignId is provided, filter audiences that are attached to that campaign
  if (campaignId) {
    return await prisma.audience.findMany({
      where: {
        created_by: userId,
        campaignAudience: {
          some: {
            campaign_id: campaignId,
          },
        },
      },
      orderBy: {
        created_at: 'desc',
      },
    });
  }

  // If no campaignId, return all audiences for the user
  return await prisma.audience.findMany({
    where: {
        created_by:userId,
    },
    orderBy: {
      created_at: 'desc',
    },
  });
};

export const campaignLeadsList = async (campaign_id: string,
  leadIdsNot?: string[]
) => {
  try {
    // Step 1: Get all audience_ids for the campaign
    const campaignAudiences = await prisma.campaignAudience.findMany({
      where: { campaign_id },
      select: { audience_id: true },
    });

    const audienceIds = campaignAudiences.map(a => a.audience_id);
    if (audienceIds.length === 0) return [];

    // Step 2: Get leads directly via their audienceLeads relation
    const leads = await prisma.leads.findMany({
      where: {
        id: leadIdsNot?.length ? { notIn: leadIdsNot } : undefined,
        audienceLeads: {
          some: {
            audience_id: { in: audienceIds },
          },
        },
      },
    });
console.log("leads222--",leads);

    return leads;

  } catch (error) {
    console.error("Error fetching campaign leads:", error);
    throw new Error("Failed to fetch campaign leads.");
  }
};

