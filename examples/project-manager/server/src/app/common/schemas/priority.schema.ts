import { z } from 'zod';

export const prioritySchema = z.number().int().min(0).max(3);
