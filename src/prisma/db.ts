import 'dotenv/config';
import * as path from 'node:path';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const contractJson = require(
  path.join(process.cwd(), 'src', 'prisma', 'contract.json'),
);
export const contract = contractFromJson<Contract>(contractJson);

export const db = postgres({
  contract,
  url: process.env['DATABASE_URL']!,
});
