import prisma from '../client';

const findIdentityById = async (id: string) => {
  return await prisma.identities.findUnique({
    where: { id },
    include: {
      connection_requests: true,

    },
  });
};

const getAllIdentities = async (userId:string) => {
  const identities = await prisma.identities.findMany({
    orderBy: {
      created_at: 'desc'
    },
    where: {
      deleted_at: null,
      user_id:userId
    },
    select: {
      id: true,
      name: true,
      image: true,
      user_id: true,
      created_at: true,
      updated_at: true,
      user: {
        select: {
          name: true
        }
      }
    }
  });

  // Get connection status for each identity
  const identitiesWithConnections = await Promise.all(
    identities.map(async (identity) => {
      const linkedinConnection = await prisma.identity_connection_request.findFirst({
        where: {
          identity_id: identity.id,
          type: 'LINKEDIN'
        }
      });

      const smtpConnection = await prisma.identity_connection_request.findFirst({
        where: {
          identity_id: identity.id,
          type: {in:['SMTP/IMAP','gmail']}
        },
        select: {
          type : true,
          connection_data: true,
          connection_status: true,
          result_status: true,
          result: true
        }
      });

      return {
        ...identity,
        linkedin_sign: linkedinConnection ?  linkedinConnection?.connection_status : "requested",

        email_detail: {
         ...smtpConnection
        }
      };
    })
  );

  return identitiesWithConnections;
};

const softDeleteIdentity = async (id: string) => {
  return prisma.identities.update({
    where: { id },
    data: {
      deleted_at: new Date()
    }
  });
};

const createIdentity = async (data: {
  name: string;
  user_id?: string;
  company_name: string;
  email: string;
  image?: string;
}) => {
  return await prisma.identities.create({
    data: {
      name: data?.name,
      user_id: data.user_id || '',
      company_name: data.company_name,
      email: data.email,
      image: data.image,

    }
  });
};


export default {
  getAllIdentities,
  softDeleteIdentity,
  createIdentity,
  findIdentityById
};
