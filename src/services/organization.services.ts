import axios from 'axios';
import logger from '../config/logger';

interface OrganizationData {
  name?: string;
  domain?: string;
  industry?: string;
  size?: string;
  location?: string;
}

interface ApolloOrganizationResponse {
  organization: {
    id: string;
    name: string;
    domain: string;
    industry: string;
    employees_count: number;
    founded_year: number;
    linkedin_url: string;
    website_url: string;
  };
}

const searchOrganizationByDomain = async (domain: string): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.post<ApolloOrganizationResponse>(
      `${url}organizations/search`,
      { domain },
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'x-api-key': apiKey,
          'accept': 'application/json',
        },
      }
    );

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      logger.error('Apollo API Error:', error.response?.data || error.message);
    } else {
      logger.error('Unexpected Error:', (error as Error).message);
    }
    return null;
  }
};

const searchOrganizations = async (searchParams: OrganizationData): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.post(
      `${url}organizations/search`,
      searchParams,
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'x-api-key': apiKey,
          'accept': 'application/json',
        },
      }
    );

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      logger.error('Apollo API Error:', error.response?.data || error.message);
    } else {
      logger.error('Unexpected Error:', (error as Error).message);
    }
    return null;
  }
};

const getOrganizationById = async (organizationId: string): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.get(
      `${url}organizations/${organizationId}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'x-api-key': apiKey,
          'accept': 'application/json',
        },
      }
    );

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      logger.error('Apollo API Error:', error.response?.data || error.message);
    } else {
      logger.error('Unexpected Error:', (error as Error).message);
    }
    return null;
  }
};

const OrganizationService = {
  searchOrganizationByDomain,
  searchOrganizations,
  getOrganizationById,
};

export default OrganizationService; 