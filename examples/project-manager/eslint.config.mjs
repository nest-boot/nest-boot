import app from '@nest-boot/eslint/app';
import { defineConfig } from 'eslint/config';

export default defineConfig([{ ignores: ['web/**', '.cache/**'] }, ...app]);
