import { PrismaClient } from '@prisma/client';
import Password from '../utils/password';

const prisma = new PrismaClient();

async function updateUserPassword(email: string, newPassword: string) {
  try {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email }
    });

    if (!user) {
      console.log('User not found');
      return;
    }

    // Hash the new password
    const hashedPassword = await Password.encrypt(newPassword);

    // Update the user's password
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword }
    });

    console.log('Password updated successfully for user:', updatedUser.email);
  } catch (error) {
    console.error('Error updating password:', error);
  } finally {
    await prisma.$disconnect();
  }
}

// Get email and password from command line arguments
const email = process.argv[2];
const newPassword = process.argv[3];

if (!email || !newPassword) {
  console.log('Please provide email and new password as arguments');
  console.log('Usage: ts-node update-password.ts <email> <new-password>');
  process.exit(1);
}

updateUserPassword(email, newPassword); 