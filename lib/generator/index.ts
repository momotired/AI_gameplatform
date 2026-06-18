import { TemplateGameGenerator } from "@/lib/generator/template-generator";
import { storageService } from "@/lib/storage";

export type { GameGenerator, GenerateGameInput, GenerateGameResult } from "@/lib/generator/types";
export { TemplateGameGenerator } from "@/lib/generator/template-generator";

export const gameGenerator = new TemplateGameGenerator(storageService);
