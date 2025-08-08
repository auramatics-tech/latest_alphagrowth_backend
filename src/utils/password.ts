import bcrypt from 'bcryptjs';

async function encrypt(password: string) {
  console.log('Password.encrypt called with password length:', password.length);
  try {
    const encryptedPassword = await bcrypt.hash(password, 8);
    console.log('Password.encrypt result length:', encryptedPassword.length);
    return encryptedPassword;
  } catch (error) {
    console.error('Password.encrypt error:', error);
    throw error;
  }
}

async function validate(password: string, hash: string) {
  console.log('Password.validate called with:', {
    passwordLength: password.length,
    hashLength: hash.length,
    hashStartsWith: hash.substring(0, 10) + '...'
  });
  try {
    if (!hash) {
      console.error('No hash provided for password validation');
      throw new Error('No hash provided for password validation');
    }
    const result = await bcrypt.compare(password, hash);
    console.log('Password validation result:', result);
    return result;
  } catch (error) {
    console.error('Password validation error details:', error);
    throw error;
  }
}

async function checkRules(input: string): Promise<boolean> {
  console.log('Password.checkRules called with input length:', input.length);
  try {
    const regex = /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!@#$%^&*()_+=\-[\]{}|;:'",.<>?]).{1,}$/;
    const result = regex.test(input);
    console.log('Password rules check result:', result);
    return result;
  } catch (error) {
    console.error('Password rules check error:', error);
    throw error;
  }
}

const Password = {
  encrypt,
  validate,
  checkRules
};

export default Password;
