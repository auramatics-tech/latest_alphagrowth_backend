function validate(phone_number: string): boolean {
  return phone_number.length === 10;
}

function convert(phone_number: string): number {
  phone_number = phone_number.trim().replace(/\s+/g, '');
  const isValidNumber = validate(phone_number);
  if (!isValidNumber) {
    throw new Error('Invalid Phone Number');
  }
  return parseInt(phone_number);
}

const PhoneNumber = {
  validate,
  convert
};

export default PhoneNumber;
