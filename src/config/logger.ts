import winston from 'winston';

import config from './config';

const enumerateErrorFormat = winston.format((info) => {
  if (info instanceof Error) {
    Object.assign(info, { message: info.stack });
  }
  return info;
});

const maskStructuredPII = winston.format((info) => {
  let data: any;

  // Attempt to parse message if it's a Buffer or string
  try {
    const raw = Buffer.isBuffer(info.message) ? info.message.toString('utf8') : info.message;

    info.message = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return info; // Exit if parsing fails
  }

  data = typeof info.message === 'object' ? info.message : {};

  // Mask card BIN
  if (typeof data?.card?.bin === 'string') {
    data.card.bin = data.card.bin.slice(0, 6) + '***';
  }

  // Mask IP address
  if (typeof data?.device?.ip === 'string') {
    const [a, , , d] = data.device.ip.split('.');
    if (a && d) {
      data.device.ip = `${a}.***.***.${d}`;
    }
  }

  // Mask name on card
  if (typeof data?.card?.nameOnCard === 'string') {
    const name = data.card.nameOnCard;
    data.card.nameOnCard =
      name.length > 4 ? name.slice(0, 2) + '***' + name.slice(-2) : '*'.repeat(name.length);
  }

  // Mask PNR Boarding Passes
  if (Array.isArray(data.pnrBoardingPasses)) {
    data.pnrBoardingPasses = data.pnrBoardingPasses.map((pass: any) => {
      const masked = { ...pass };

      // Mask PNR number
      if (typeof masked.pnrNo === 'string') {
        masked.pnrNo =
          masked.pnrNo.length > 2
            ? masked.pnrNo[0] + '*'.repeat(masked.pnrNo.length - 2) + masked.pnrNo.slice(-1)
            : '*'.repeat(masked.pnrNo.length);
      }

      // Mask boarding pass string
      if (typeof masked.boardingPassString === 'string') {
        const str = masked.boardingPassString;
        masked.boardingPassString =
          str.length >= 6 ? str.slice(0, 3) + '***' + str.slice(-3) : '******';
      }

      return masked;
    });
  }

  info.message = data;
  return info;
});

const logger = winston.createLogger({
  level: config.env === 'development' ? 'debug' : 'info',
  format: winston.format.combine(
    maskStructuredPII(),
    enumerateErrorFormat(),
    config.env === 'development' ? winston.format.colorize() : winston.format.uncolorize(),
    winston.format.splat(),
    winston.format.printf(({ level, message, timestamp }) => {
      const output = typeof message === 'object' ? JSON.stringify(message) : message;
      return `${level}: ${output}`;
    })
  ),
  transports: [
    new winston.transports.Console({
      stderrLevels: ['error']
    })
  ]
});

export default logger;
