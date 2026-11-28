import { InputType } from '@nest-boot/graphql';

import { FileFieldsInput } from './file-fields.input.js';

@InputType()
export class UpdateFileInput extends FileFieldsInput {}
