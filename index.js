import { makeBenchmarkTools } from './benchmark.js';
import { createTrainingClient, makeTools } from './training.js';

export const name = 'dsh-boji-tank';
export const inject = ['tools'];

export function apply(ctx) {
  const client = createTrainingClient();
  for (const tool of [...makeTools(client), ...makeBenchmarkTools(client)]) ctx.tools.register(tool);
}
