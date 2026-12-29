import { createContext } from "react";

export const EditorFeatures = createContext<{
  dnd: boolean;
  slashCommand: boolean;
  pickImage?: () => void;
}>({ dnd: true, slashCommand: true });
