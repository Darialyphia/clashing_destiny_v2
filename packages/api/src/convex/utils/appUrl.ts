import { AppError } from './error';

export const getAppUrl = () => {
  const url = process.env.APP_URL;
  if (!url) throw new AppError('APP_URL is not configured');
  return url.replace(/\/$/, '');
};
