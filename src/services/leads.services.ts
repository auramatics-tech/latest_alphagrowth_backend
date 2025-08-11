import prisma from '../client';
import { faker } from '@faker-js/faker'; // You must install this: npm install @faker-js/faker

interface PaginationParams {
  page: number;
  limit: number;
}

interface bLeadInput {
  bio?: string;
  picture?: string;
  profile_url: string;
  location?: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  phone?: string;
  unsubscribed?: boolean;
  pro_email?: string;
  perso_email?: string;
  job?: string;
  website?: string;
  industry?: string;
  linkedin?: string;
  twitter?: string;
  gender?: string;
  audience_id?: string;
  user_id?: string;
}
interface LeadInput {
  user_id: string;
  leads: {
    profile_url: string;
    [key: string]: any;
  }[];
  campaign_id?: String
  audience_id?: String
  audience_name?: String
}
const listLeads = async ({ page, limit }: PaginationParams) => {
  const skip = (page - 1) * limit;

  const [leads, total] = await Promise.all([
    prisma.leads.findMany({
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
      // include: {
      //   audience: true
      // }
    }),
    prisma.leads.count()
  ]);

  const totalPages = Math.ceil(total / limit);

  return { leads, total, totalPages };
};


const binboxListLeads = async ({ page, limit }: PaginationParams, userId: any) => {
  const skip = (page - 1) * limit;

  const whereClause = {
    // has_replied: true,
    userLeads: {
      some: {
        user_id: userId,
        has_replied: true
      }
    }
  };

  const [leads, total] = await Promise.all([
    prisma.leads.findMany({
      where: whereClause,
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
      // include: {
      //   audience: true
      // }
    }),
    prisma.leads.count({
      where: whereClause
    })
  ]);

  const totalPages = Math.ceil(total / limit);

  return { leads, total, totalPages };
};

const inboxListLeads = async ({ page, limit }: PaginationParams, userId: string) => {
  const skip = (page - 1) * limit;

  const whereClause = {
    user_id: userId,
  };

  const [leads, total] = await Promise.all([
    prisma.message_replied_leads.findMany({
      where: whereClause,
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
      include: {
        lead: true,      // includes related lead
        user: true,      // includes user info (optional since you already have userId)
        identity: true,  // includes identity info
      },
    }),
    prisma.message_replied_leads.count({
      where: whereClause,
    }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return { leads, total, totalPages };
};


const createDummyLeads = async (count: number = 10) => {
  const leadsData = Array.from({ length: count }).map(() => ({
    bio: faker.person.bio(),
    picture: faker.image.avatar(),
    profile_url: faker.internet.url(),
    location: faker.location.city(),
    created_at: new Date(),
    updated_at: new Date(),
    first_name: faker.person.firstName(),
    last_name: faker.person.lastName(),
    company_name: faker.company.name(),
    phone: faker.phone.number(),
    unsubscribed: faker.datatype.boolean(),
    pro_email: faker.internet.email(),
    perso_email: faker.internet.email(),
    job: faker.person.jobTitle(),
    website: faker.internet.url(),
    industry: faker.commerce.department(),
    linkedin: `https://linkedin.com/in/${faker.internet.userName()}`,
    twitter: `@${faker.internet.userName()}`,
    gender: faker.person.sexType(),
    audience_id: null, // or set a valid UUID if needed
  }));

  await prisma.leads.createMany({
    data: leadsData,
    skipDuplicates: true,
  });

  return { message: `${count} dummy leads created.` };
};

// const upsertLead = async (data: bLeadInput) => {
//   if (!data.profile_url || !data.user_id) {
//     throw new Error("profile_url and user_id are required");
//   }

//   const existingLead = await prisma.leads.findFirst({
//     where: {
//       profile_url: data.profile_url,
//       user_id: data.user_id,
//     },
//   });

//   if (existingLead) {
//     const updatedFields: Partial<typeof existingLead> = {};

//     for (const [key, value] of Object.entries(data)) {
//       if (
//         value !== undefined &&
//         value !== null &&
//         value !== '' &&
//         key !== 'profile_url' &&
//         key !== 'user_id'
//       ) {
//         updatedFields[key as keyof typeof existingLead] = value;
//       }
//     }

//     return prisma.leads.update({
//       where: { id: existingLead.id },
//       data: {
//         ...updatedFields,
//         updated_at: new Date(),
//       },
//     });
//   }

//   return prisma.leads.create({
//     data,
//   });
// };



const upsertLeadsBatch = async ({ user_id, leads, campaign_id, audience_id, audience_name }: LeadInput) => {
  if (!user_id || !Array.isArray(leads)) {
    throw new Error("user_id and leads array are required");
  }
  let audienceId: any = audience_id;
  console.log("user_id----", user_id);

  if (!audience_id && (typeof (audience_name) == "string")) {

    const existingAudience = await prisma.audience.findFirst({
      where: {
        audience_name,
        created_by: user_id,
      },
    });

    if (existingAudience) {
      audienceId = existingAudience.id
    } else {
      audienceId = await prisma.audience.create({
        data: {
          audience_name, created_by: user_id,      // Ensure `userId` is available
        }
      });
      audienceId = audienceId.id
    }

  }

  const results = [];

  for (let leadData of leads) {
    // const excludedFields = ['id'];
  //   leadData = Object.fromEntries(
  //   Object.entries(leadData).filter(([key, _]) => !excludedFields.includes(key))
  // );

    const { profile_url } = leadData;

    if (!profile_url) continue;

    // 1. Check if lead exists by profile_url (for any user)
    let lead = await prisma.leads.findFirst({
      where: { profile_url },
    });

    if (!lead) {
      // 2. Create new lead
      lead = await prisma.leads.create({
        data: {
          ...leadData,
          created_at: new Date(),
          updated_at: new Date(),
        },
      });

    } else {

      // 3. Update the lead only if incoming values are non-null and meaningful
      const updatedFields: Record<string, any> = {};

      for (const [key, value] of Object.entries(leadData)) {
        if (
          value !== undefined &&
          value !== null &&
          value !== '' &&
          key !== 'profile_url'
        ) {
          updatedFields[key] = value;

        }
      }

      if (Object.keys(updatedFields).length > 0) {
        await prisma.leads.update({
          where: { id: lead.id },
          data: {
            ...updatedFields,
            updated_at: new Date(),
          },
        });
      }
    }

    // 4. Create relation in user_leads if not already linked
    const existingRelation = await prisma.userLeads.findFirst({
      where: {
        user_id,
        lead_id: lead.id,
      },
    });

    if (!existingRelation) {
      await prisma.userLeads.create({
        data: {
          user_id,
          lead_id: lead.id,
        },
      });
    }
    if (audienceId && typeof (audienceId) == "string") {
      const existingCampaignLead = await prisma.audienceLeads.findFirst({
        where: {
          audience_id: audienceId,
          lead_id: lead.id,
        },
      });

      if (!existingCampaignLead) {
        await prisma.audienceLeads.create({
          data: {
            audience_id: audienceId,
            lead_id: lead.id,
            is_completed: false,
          },
        });
      }
    }
    results.push(lead);
  }

  if (campaign_id && typeof campaign_id === "string") {
    console.log("campaign_id11111111111111111111111", campaign_id, audienceId);
  
    // First, delete all campaignAudience records with the same campaign_id
    await prisma.campaignAudience.deleteMany({
      where: {
        campaign_id: campaign_id,
      },
    });
  
    // Then create the new campaign-audience relation
    await prisma.campaignAudience.create({
      data: {
        audience_id: audienceId,
        campaign_id: campaign_id,
        is_completed: false,
      },
    });
  }
  
  return results;
};

const getLeadDetail = async (leadId: string) => {

  const lead = await prisma.leads.findUnique({
    where: { id: leadId },
    include: {
      userLeads: true
    }

  });

  return lead;
};
const LeadsService = {
  listLeads,
  createDummyLeads,
  upsertLeadsBatch,
  inboxListLeads,
  getLeadDetail
};

export default LeadsService;
