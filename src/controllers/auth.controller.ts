import httpStatus from 'http-status';
import Jwt from 'jsonwebtoken';
import catchAsync from '../utils/catchAsync';
import UserService from '../services/user.services';
import config from '../config/config';
import Password from '../utils/password';
import { BusinessService, GTMService, ICPService } from '../services';
import { log } from 'node:console';
import { USER_PROFILE_STATUS } from '../config/constants';

const loginUser = catchAsync(async (req, res): Promise<any> => {
  try {
    const { email, password } = req.body as {
      email: string;
      password: string;
    };

    console.log('Attempting login for email:', email);

    // Check environment variables first
    if (!config.jwt.secret) {
      console.error('JWT_SECRET is not set in config');
      return res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
        error: {
          errorCode: 'EDC500',
          errorMessage: 'Server configuration error: JWT_SECRET not set'
        }
      });
    }

    if (!config.jwt.JWT_ISSUER) {
      console.error('JWT_ISSUER is not set in config');
      return res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
        error: {
          errorCode: 'EDC500',
          errorMessage: 'Server configuration error: JWT_ISSUER not set'
        }
      });
    }

    const userExist = await UserService.findOne({
      where: {
        email
      }
    });

    console.log('User found:', userExist ? 'Yes' : 'No');
    if (userExist) {
      console.log('User details:', {
        id: userExist.id,
        email: userExist.email,
        hasPassword: !!userExist.password,
        passwordLength: userExist.password?.length
      });
    }

    if (userExist == null) {
      return res.status(httpStatus.BAD_REQUEST).send({
        data: {},
        error: {
          code: '400',
          message: 'Invalid Credentials'
        }
      });
    }

    if (!userExist.password) {
      console.error('User exists but has no password set');
      return res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
        error: {
          errorCode: 'EDC500',
          errorMessage: 'User account is not properly configured'
        }
      });
    }

    try {
      const validPassword = await Password.validate(password, userExist.password);
      console.log('Password validation result:', validPassword);

      if (!validPassword) {
        return res.status(httpStatus.BAD_REQUEST).send({
          data: {},
          error: {
            code: '400',
            message: 'Invalid Credentials'
          }
        });
      }
    } catch (validationError) {
      console.error('Password validation error:', validationError);
      return res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
        error: {
          errorCode: 'EDC500',
          errorMessage: 'Error validating password'
        }
      });
    }

    try {
      console.log('Attempting to sign JWT token...');

      // Log the payload we're trying to sign
      const payload = {
        user_id: userExist.id,
        aud: '/v1/self/*',
        iss: config.jwt.JWT_ISSUER
      };
      console.log('JWT payload:', payload);

      // const token = Jwt.sign(
      //   payload,
      //   config.jwt.secret,
      //   {
      //     expiresIn: '1h',
      //     algorithm: 'HS256'  // Using HMAC-SHA256 instead of RSA
      //   }
      // );
      const token = UserService.generateToken(userExist.id);
      console.log('JWT token generated successfully');

      // Get user details without sensitive information
      const userDetails = {
        id: userExist.id,
        email: userExist.email,
        name: userExist.name
      };

      const userProfileStatus = await checkUserProfile(userExist.id);



      return res.status(httpStatus.OK).send({
        data: {
          message: 'Login successfully',
          token: token,
          user: userDetails,
          status: userProfileStatus
        },
        error: {}
      });
    } catch (jwtError: any) {
      console.error('JWT signing error details:', {
        name: jwtError?.name || 'Unknown',
        message: jwtError?.message || 'Unknown error',
        stack: jwtError?.stack || 'No stack trace'
      });
      return res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
        error: {
          errorCode: 'EDC500',
          errorMessage: `Error generating authentication token: ${jwtError?.message || 'Unknown error'}`
        }
      });
    }
  } catch (error: any) {
    console.error('Login error details:', {
      name: error?.name || 'Unknown',
      message: error?.message || 'Unknown error',
      stack: error?.stack || 'No stack trace'
    });
    res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
      error: {
        errorCode: 'EDC500',
        errorMessage: `Internal Server Error: ${error?.message || 'Unknown error'}`
      }
    });
  }
});

const checkUserProfile = async (id: string): Promise<number> => {
  try {
    let status: number = USER_PROFILE_STATUS.sign_up;
    const businesses = await BusinessService.findBusinessesByUserId(id);
    const icps = await ICPService.findICPsByUserId(id);
    const gtmStrategies = await GTMService.findGTMStrategiesByUserId(id);

console.log("businesses--",businesses,id);


    if (businesses.length > 0) {
      status = USER_PROFILE_STATUS.business;
    }


    if (icps.length > 0) {
      status = USER_PROFILE_STATUS.icp;
    }

    if (gtmStrategies.length > 0) {
      status = USER_PROFILE_STATUS.gtm;
    }

    return status; // Businesses exist
  } catch (error) {
    console.error("Error checking user profile:", error);
    return USER_PROFILE_STATUS.sign_up; // Indicates an error occurred
  }
};


const getMyProfile = catchAsync(async (req, res): Promise<any> => {
  try {
    const {userId} = req.body;

    if (!userId) {
      return res.status(httpStatus.UNAUTHORIZED).send({
        error: {
          errorCode: 'EDC401',
          errorMessage: 'Unauthorized access: User ID not found in request'
        }
      });
    }

    const user = await UserService.findOne({id:userId});

    if (!user) {
      return res.status(httpStatus.NOT_FOUND).send({
        error: {
          errorCode: 'EDC404',
          errorMessage: 'User not found'
        }
      });
    }

    const userProfileStatus = await checkUserProfile(userId);

    const userDetails = {
      id: user.id,
      email: user.email,
      name: user.name
    };

    return res.status(httpStatus.OK).send({
      data: {
        message: 'Profile fetched successfully',
        user: userDetails,
        status: userProfileStatus
      },
      error: {}
    });
  } catch (error: any) {
    console.error('Error fetching profile:', error);
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).send({
      error: {
        errorCode: 'EDC500',
        errorMessage: `Internal Server Error: ${error?.message || 'Unknown error'}`
      }
    });
  }
})

export default {
  loginUser,
  getMyProfile
};
