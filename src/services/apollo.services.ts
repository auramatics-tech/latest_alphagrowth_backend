import axios from 'axios';
import logger from '../config/logger';

interface Person {
  first_name: string;
  last_name: string;
  email: string;
  title: string;
  organization_name: string;
  linkedin_url: string;
}

interface ApolloPersonResponse {
  person: {
    first_name: string;
    last_name: string;
    email: string;
    title: string;
    organization: {
      name: string;
    };
    linkedin_url: string;
  };
}

const searchPersonByEmail = async (email: string): Promise<Person | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.post<ApolloPersonResponse>(
      `${url}people/match`,
      { email },
      {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
          'x-api-key': apiKey,
          'accept': 'application/json',
        },
      }
    );

    const { person } = response.data;

    return {
      first_name: person.first_name,
      last_name: person.last_name,
      email: person.email,
      title: person.title,
      organization_name: person.organization.name,
      linkedin_url: person.linkedin_url,
    };
  } catch (error) {
    if (axios.isAxiosError(error)) {
      logger.error('Apollo API Error:', error.response?.data || error.message);
    } else {
      logger.error('Unexpected Error:', (error as Error).message);
    }
    return null;
  }
};

const personProfileByID = async (employee_id: string): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.post(
      `${url}people/match`,
      {
        person_id: employee_id,
      },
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

const searchPersonProfile = async (peopleData: any[]): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.post(
      `${url}people/match`,
      peopleData,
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

const createPeopleContact = async (peopleData: any[]): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL;
  const apiKey = process.env.APOLLO_API_KEY;

  if (!url || !apiKey) {
    logger.error('Apollo API configuration missing');
    return null;
  }

  try {
    const response = await axios.post(
      `${url}contacts`,
      peopleData,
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

const searchPeople = async (params: Record<string, any>): Promise<any | null> => {
  const url = process.env.APOLLO_API_URL || 'https://api.apollo.io/api/v1/';
  const apiKey = process.env.APOLLO_API_KEY;

  if (!apiKey) {
    console.error('Apollo API key is missing.');
    return null;
  }

  try {

    const response = await axios.post(
      `${url}mixed_people/search`,
      params, // The full request body, which is an object of allowed query params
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

    console.log("error=========",error);

    if (axios.isAxiosError(error)) {
      console.error('Apollo API Error:', error.response?.data || error.message);
    } else {
      console.error('Unexpected Error:', (error as Error).message);
    }
    return null;
  }
};

const ApolloService = {
  searchPersonByEmail,
  personProfileByID,
  searchPersonProfile,
  createPeopleContact,
  searchPeople
};

export default ApolloService;
