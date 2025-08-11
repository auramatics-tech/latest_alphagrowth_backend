
import { PrismaClient } from '@prisma/client';


const prisma = new PrismaClient();
interface PaginationParams {
  leadId: String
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
}
const listInboxOfLead = async ({ leadId ,identity_id}: any) => {
  console.log("leadId---", leadId);

  const whereClause = {
    AND: [
      {
        OR: [
          { from: leadId },
          { to: leadId }
        ]
      },
      {
        identity_id: identity_id
      }
    ]
  };

  const [leads, total] = await Promise.all([
    prisma.inbox.findMany({
      where: whereClause,
      include: {
        identity: true, // 👈 this includes the related identity info
      },
          orderBy: { created_at: "asc" },
    }),
    prisma.inbox.count({ where: whereClause }),
  ]);

  return { leads, total };
};


const blistInboxOfLead = async ({ leadId }: { leadId: string }) => {
  console.log("leadId---", leadId);

  // Step 1: Fetch all inbox messages
  const leads = await prisma.inbox.findMany({
    where: {
      OR: [
        { from: leadId },
        { to: leadId }
      ]
    },
    orderBy: { created_at: 'desc' }
  });

  console.log("leads--",leads);

  // Step 2: For non-reply messages, collect all unique `from` ids
  const nonReplyLeads = leads.filter(msg => msg.type !== 'reply_message');
  const identityIds:any = [...new Set(nonReplyLeads.map(msg => msg.identity_id))];
console.log("fromIds==",identityIds);
  // Step 3: Fetch matching identities
  const identities = await prisma.identities.findMany({
    where: {
      id: { in: identityIds }
    }
  });
console.log("identities==",identities);

  const identityMap = Object.fromEntries(identities.map(identity => [identity.id, identity]));

  // Step 4: Attach identity info only to non-reply messages
  const enrichedLeads = leads.map(msg => {
    if (msg.message_type !== 'reply_message') {
      return {
        ...msg,
        from_identity: (msg.identity_id && identityMap[msg.identity_id]) || null
      };
    }
    return msg; // reply_message — no from_identity
  });

  return { leads: enrichedLeads, total: leads.length };
};






const LeadsService = {
  listInboxOfLead,

};

export default LeadsService;
