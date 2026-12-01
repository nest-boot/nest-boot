import { CustomFieldValueInput } from "../dtos/custom-field-value.input.js";

export interface CustomFieldsInput {
  customFields?: CustomFieldValueInput[] | null;
}
