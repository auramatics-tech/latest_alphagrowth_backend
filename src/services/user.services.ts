import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import config from '../config/config';
import { PrismaClient } from '@prisma/client';
import Password from '../utils/password';

const prisma = new PrismaClient();

const createUser = async (data: { name: string; email: string, password: string }) => {
  const dbresp = await prisma.user.create({
    data: {
      name: data.name.toString(),
      email: data.email,
      password: data.password
    },
    select: {
      id: true,
      name: true,
      email: true
    }
  });
  return { id: dbresp.id, name: dbresp.name, email: dbresp.email };
};

const findOne = async (query: any) => {

  try {
    const user = await prisma.user.findFirst({
      where: query.where || query, // Handle both direct query and nested where
      select: {
        id: true,
        email: true,
        name: true,
        password: true
      }
    });
    user ? {
      id: user.id,
      email: user.email,
      hasPassword: !!user.password,
      passwordLength: user.password?.length
    } : 'No user found';
    return user;
  } catch (error) {
    console.error('UserService.findOne error:', error);
    throw error;
  }
};

const findMany = async (where: any) => {
  return await prisma.user.findMany({
    where
  });
};

const findCustomerByID = async (id: string) => {
  console.log('UserService.findCustomerByID id:', id);
  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true
      }
    });
    console.log('UserService.findCustomerByID result:', user ? {
      id: user.id,
      email: user.email
    } : 'No user found');
    return user;
  } catch (error) {
    console.error('UserService.findCustomerByID error:', error);
    throw error;
  }
};

const findCustomerByEmail = async (email: string) => {
  console.log('UserService.findCustomerByEmail email:', email);
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true
      }
    });
    console.log('UserService.findCustomerByEmail result:', user ? {
      id: user.id,
      email: user.email
    } : 'No user found');
    return user;
  } catch (error) {
    console.error('UserService.findCustomerByEmail error:', error);
    throw error;
  }
};

const updatePassword = async (userId: string, newPassword: string) => {
  console.log('UserService.updatePassword userId:', userId);
  try {
    const hashedPassword = await Password.encrypt(newPassword);
    const user = await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
      select: {
        id: true,
        name: true,
        email: true
      }
    });
    console.log('UserService.updatePassword result:', {
      id: user.id,
      email: user.email
    });
    return user;
  } catch (error) {
    console.error('UserService.updatePassword error:', error);
    throw error;
  }
};

const authenticateUser = async (email: string, password: string) => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.password) {
    return null;
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return null;
  }

  return user;
};

const generateToken = (userId: string) => {
  return jwt.sign({ userId }, config.jwt.secret, {
    expiresIn: `${config.jwt.accessExpirationMinutes}m`,
  });
};

const createUserWithGoogle = async (googleData: { email: string; google_id: string; name: string }) => {
  const { email, google_id, name } = googleData;

  let user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    if (!user.google_id) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { google_id },
      });
    }
  } else {
    const hashedPassword = await bcrypt.hash(google_id, 10);
    user = await prisma.user.create({
      data: { name, email, password: hashedPassword, google_id },
    });
  }

  return user;
};

const createUserWithLinkedIn = async (linkedInData: { email: string; linkedin_id: string; name: string }) => {
  const { email, linkedin_id, name } = linkedInData;

  let user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    if (!user.linkedin_id) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { linkedin_id },
      });
    }
  } else {
    const hashedPassword = await bcrypt.hash(linkedin_id, 10);
    user = await prisma.user.create({
      data: { name, email, password: hashedPassword, linkedin_id },
    });
  }

  return user;
};

const UserService = {
  createUser,
  findCustomerByID,
  findCustomerByEmail,
  findOne,
  findMany,
  authenticateUser,
  generateToken,
  createUserWithGoogle,
  createUserWithLinkedIn,
  updatePassword
};

export default UserService;
