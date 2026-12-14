import { ConvexClient, type MutationOptions } from 'convex/browser';
import {
  type FunctionArgs,
  type FunctionReference,
  type FunctionReference_future,
  type FunctionReturnType,
  getFunctionName
} from 'convex/server';

export class ConvexVueClient extends ConvexClient {
  async mutation<
    Mutation extends
      | FunctionReference<'mutation'>
      | FunctionReference_future<'mutation'>,
    Args extends FunctionArgs<Mutation>
  >(
    mutation: Mutation,
    args: Args,
    options: MutationOptions
  ): Promise<Awaited<FunctionReturnType<Mutation>>> {
    if (this.disabled) throw new Error('ConvexClient is disabled');

    return await this.client.mutation(getFunctionName(mutation), args, options);
  }
}
