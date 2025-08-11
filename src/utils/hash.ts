import { createHash } from 'crypto';
// import { cardService } from '../services';

function generate(data: unknown) {
  return createHash('sha256').update(JSON.stringify(data)).digest('base64');
}

function validate(hash: string, data: unknown) {
  const dataHash = generate(data);
  return hash === dataHash;
}

function isValid(hash: string) {
  return hash.length == 44 && hash.endsWith('=');
}

export const generateCardHash = async (input: string, binSalt?: string): Promise<string> => {
  if (binSalt) {
    const binSaltValue = JSON.parse(binSalt);
    input = binSaltValue.prefix + input + binSaltValue.suffix;
  }
  return createHash('sha256').update(input).digest('hex');
};

const HASH = {
  generate,
  validate,
  isValid,
  generateCardHash
};

export default HASH;
