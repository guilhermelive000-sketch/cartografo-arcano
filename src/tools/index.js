// Registro das ferramentas (ordem e grupos como no Dungeondraft).
import { selectTool } from "./select.js";
import { buildingTool, patternTool, roofTool, wallTool, pathTool } from "./shapes.js";
import { terrainTool, caveTool, waterTool } from "./brushes.js";
import { objectTool, scatterTool, lightTool, textTool, noteTool, portalTool, traceTool } from "./place.js";

export const TOOL_GROUPS = [
  { name: "Seleção", tools: [selectTool] },
  { name: "Construir", tools: [buildingTool, wallTool, portalTool, caveTool, patternTool, roofTool] },
  { name: "Terreno", tools: [terrainTool, waterTool, pathTool] },
  { name: "Objetos", tools: [objectTool, scatterTool] },
  { name: "Efeitos", tools: [lightTool, textTool, noteTool, traceTool] },
];
export const TOOLS = Object.fromEntries(TOOL_GROUPS.flatMap((g) => g.tools).map((t) => [t.id, t]));
