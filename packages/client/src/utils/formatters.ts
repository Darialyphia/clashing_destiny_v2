export const formatAbilityText = (a: {
  manaCost: number;
  description: string;
  shouldExhaust: boolean;
}) => {
  return `<rt-ability cost="${a.manaCost}" exhaust="${a.shouldExhaust}"></rt-ability> ${a.description}`;
};

// errors thrown by the api are ConvexErrors carrying a { message } payload
export const getErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = (error as { data: unknown }).data;
    if (data && typeof data === 'object' && 'message' in data) {
      return String((data as { message: unknown }).message);
    }
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong';
};
