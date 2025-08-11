import axios from 'axios';
import logger from '../config/logger';

interface GoogleAuthResponse {
  data: {
    email: string;
    sub: string;
    name: string;
    picture?: string;
  };
}

interface LinkedInProfileResponse {
  id: string;
  localizedFirstName: string;
  localizedLastName: string;
}

interface LinkedInEmailResponse {
  elements: Array<{
    'handle~': {
      emailAddress: string;
    };
  }>;
}

const checkGoogleAuth = async (token: string): Promise<GoogleAuthResponse> => {
  try {
    const response = await axios.get(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${token}`
    );

    return {
      data: {
        email: response.data.email,
        sub: response.data.sub,
        name: response.data.name,
        picture: response.data.picture,
      },
    };
  } catch (error) {
    logger.error('Google Auth Error:', error);
    throw new Error('Invalid Google token');
  }
};

const checkLinkedInAuth = async (token: string) => {
  try {
    // Get LinkedIn profile
    const profileResponse = await axios.get<LinkedInProfileResponse>(
      'https://api.linkedin.com/v2/people/~',
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    // Get LinkedIn email
    const emailResponse = await axios.get<LinkedInEmailResponse>(
      'https://api.linkedin.com/v2/emailAddresses?q=members&projection=(elements*(handle~))',
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const email = emailResponse.data.elements[0]?.['handle~']?.emailAddress;

    return {
      profileResponse: profileResponse.data,
      email,
    };
  } catch (error) {
    logger.error('LinkedIn Auth Error:', error);
    throw new Error('Invalid LinkedIn token');
  }
};

const SocialMediaService = {
  checkGoogleAuth,
  checkLinkedInAuth,
};

export default SocialMediaService; 